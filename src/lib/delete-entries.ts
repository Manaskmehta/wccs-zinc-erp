import {
  ISSUE_COL,
  INWARD_COL,
  rowToCanonicalInward,
  rowToCanonicalIssue,
} from '@/lib/sheet-schema';
import {
  appendDeletedEntry,
  deleteSheetRowById,
  readDeletedEntityIds,
  readSheet,
  restoreInwardAfterIssueDelete,
  setInwardBalanceAndStatus,
} from '@/lib/sheets';
import { InwardImportGroup, matchesInwardImportGroup, rowToInward } from '@/lib/inward';
import { v4 as uuidv4 } from 'uuid';

export class DeleteValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DeleteValidationError';
  }
}

function sumIssuedPcsForInward(
  issues: ReturnType<typeof rowToCanonicalIssue>[],
  inwardId: string
): number {
  return issues
    .filter((issue) => issue.inward_id === inwardId)
    .reduce((sum, issue) => sum + issue.issued_pcs, 0);
}

function assertInwardBalanceConsistent(
  inward: ReturnType<typeof rowToInward>,
  activeIssues: ReturnType<typeof rowToCanonicalIssue>[]
): void {
  const issuedTotal = sumIssuedPcsForInward(activeIssues, inward.inward_id);
  const expectedBalance = inward.total_pcs - issuedTotal;

  if (expectedBalance !== inward.balance_pcs) {
    throw new DeleteValidationError(
      `Stock mismatch for bundle ${inward.ingot_batch_no}: ` +
        `expected balance ${expectedBalance} pcs (total ${inward.total_pcs} − issued ${issuedTotal}) ` +
        `but sheet shows ${inward.balance_pcs} pcs. Fix data before deleting.`
    );
  }

  if (expectedBalance < 0) {
    throw new DeleteValidationError(
      `Over-issued stock for bundle ${inward.ingot_batch_no}: ` +
        `issues total ${issuedTotal} pcs exceeds bundle total ${inward.total_pcs} pcs.`
    );
  }
}

function inwardRowToRecord(row: string[]): Record<string, string | number> {
  const inward = rowToCanonicalInward(row);
  return {
    inward_id: inward.inward_id,
    vendor_id: inward.vendor_id,
    invoice_no: inward.invoice_no,
    invoice_date: inward.invoice_date,
    make: inward.make,
    inward_location: inward.inward_location,
    batch_no: inward.batch_no,
    ingot_batch_no: inward.ingot_batch_no,
    net_qty_kg: inward.net_qty_kg,
    gross_qty_kg: inward.gross_qty_kg,
    total_pcs: inward.total_pcs,
    balance_pcs: inward.balance_pcs,
    status: inward.status,
    created_at: inward.created_at,
  };
}

function issueRowToRecord(row: string[]): Record<string, string | number> {
  const issue = rowToCanonicalIssue(row);
  return {
    issue_id: issue.issue_id,
    shift: issue.shift,
    time: issue.time,
    issue_date: issue.issue_date,
    plant_id: issue.plant_id,
    inward_id: issue.inward_id,
    ingot_batch_no: issue.ingot_batch_no,
    issued_pcs: issue.issued_pcs,
    gross_qty_kg: issue.gross_qty_kg,
    created_at: issue.created_at,
  };
}

export interface DeleteIssueResult {
  issue_id: string;
  inward_id: string;
  ingot_batch_no: string;
  issued_pcs: number;
  balance_before: number;
  balance_after: number;
  status_after: 'IN_STOCK' | 'ISSUED';
}

export async function deleteIssueEntry(
  issueId: string,
  deletedReason = ''
): Promise<DeleteIssueResult> {
  const trimmedId = issueId?.trim();
  if (!trimmedId) {
    throw new DeleteValidationError('issue_id is required');
  }

  const alreadyDeleted = await readDeletedEntityIds('issue');
  if (alreadyDeleted.has(trimmedId)) {
    throw new DeleteValidationError(`Issue ${trimmedId} was already deleted`);
  }

  const issueRows = await readSheet('issues');
  const issueRow = issueRows.find((row) => row[ISSUE_COL.issue_id] === trimmedId);
  if (!issueRow) {
    throw new DeleteValidationError(`Issue ${trimmedId} not found`);
  }

  const issue = rowToCanonicalIssue(issueRow);
  const activeIssues = issueRows.filter((row) => row[0]).map((row) => rowToCanonicalIssue(row));

  const inwardRows = await readSheet('inward_stock');
  const inwardRow = inwardRows.find((row) => row[INWARD_COL.inward_id] === issue.inward_id);
  if (!inwardRow) {
    throw new DeleteValidationError(
      `Linked inward ${issue.inward_id} not found for issue ${issue.ingot_batch_no}`
    );
  }

  const inward = rowToInward(inwardRow);
  assertInwardBalanceConsistent(inward, activeIssues);

  if (issue.issued_pcs < 1) {
    throw new DeleteValidationError(`Issue ${trimmedId} has invalid issued_pcs`);
  }

  if (inward.balance_pcs + issue.issued_pcs > inward.total_pcs) {
    throw new DeleteValidationError(
      `Cannot reverse issue: restoring ${issue.issued_pcs} pcs would exceed bundle total ` +
        `(${inward.balance_pcs} + ${issue.issued_pcs} > ${inward.total_pcs})`
    );
  }

  const { balanceBefore, balanceAfter, statusAfter } = await restoreInwardAfterIssueDelete(
    issue.inward_id,
    issue.issued_pcs
  );

  const reversalNote =
    `Restored ${issue.issued_pcs} pcs to inward ${issue.inward_id} ` +
    `(balance ${balanceBefore} → ${balanceAfter}, status → ${statusAfter})`;

  try {
    await appendDeletedEntry([
      uuidv4(),
      'issue',
      issue.issue_id,
      new Date().toISOString(),
      deletedReason.trim(),
      reversalNote,
      JSON.stringify(issueRowToRecord(issueRow)),
    ]);

    await deleteSheetRowById('issues', ISSUE_COL.issue_id, trimmedId);
  } catch (err) {
    await setInwardBalanceAndStatus(
      issue.inward_id,
      balanceBefore,
      inward.status
    ).catch(() => {
      /* best-effort rollback */
    });
    throw err;
  }

  return {
    issue_id: issue.issue_id,
    inward_id: issue.inward_id,
    ingot_batch_no: issue.ingot_batch_no,
    issued_pcs: issue.issued_pcs,
    balance_before: balanceBefore,
    balance_after: balanceAfter,
    status_after: statusAfter,
  };
}

export interface DeleteInwardInvoiceResult {
  invoice_no: string;
  vendor_id: string;
  make: string;
  inward_location: string;
  deleted_count: number;
  total_pcs: number;
}

export async function deleteInwardImportGroup(
  group: InwardImportGroup,
  deletedReason = ''
): Promise<DeleteInwardInvoiceResult> {
  const trimmedInvoice = group.invoice_no?.trim();
  const trimmedVendor = group.vendor_id?.trim();
  if (!trimmedInvoice || !trimmedVendor || !group.make || !group.inward_location || !group.created_at) {
    throw new DeleteValidationError('invoice_no, vendor_id, make, inward_location, and created_at are required');
  }

  const inwardRows = await readSheet('inward_stock');
  const matchingRows = inwardRows.filter((row) =>
    matchesInwardImportGroup(rowToInward(row), group)
  );

  if (matchingRows.length === 0) {
    throw new DeleteValidationError(
      `No inward entries found for invoice ${trimmedInvoice} (${group.make.toUpperCase()}, ${group.inward_location})`
    );
  }

  const issueRows = await readSheet('issues');
  const activeIssues = issueRows.filter((row) => row[0]).map((row) => rowToCanonicalIssue(row));

  const validationErrors: string[] = [];
  for (const row of matchingRows) {
    const inward = rowToInward(row);
    const linkedIssues = activeIssues.filter((issue) => issue.inward_id === inward.inward_id);
    if (linkedIssues.length > 0) {
      validationErrors.push(
        `Bundle ${inward.ingot_batch_no} has ${linkedIssues.length} active issue(s)`
      );
      continue;
    }
    try {
      assertInwardBalanceConsistent(inward, activeIssues);
    } catch (err) {
      if (err instanceof DeleteValidationError) validationErrors.push(err.message);
      continue;
    }
    if (inward.balance_pcs !== inward.total_pcs) {
      validationErrors.push(
        `Bundle ${inward.ingot_batch_no} is partially issued (${inward.balance_pcs}/${inward.total_pcs} pcs remaining)`
      );
    }
  }

  if (validationErrors.length > 0) {
    throw new DeleteValidationError(
      `Cannot delete inward for invoice ${trimmedInvoice}: ${validationErrors.join('; ')}`
    );
  }

  let totalPcs = 0;
  for (const row of matchingRows) {
    const inward = rowToInward(row);
    totalPcs += inward.total_pcs;
    await deleteInwardEntry(inward.inward_id, deletedReason);
  }

  return {
    invoice_no: trimmedInvoice,
    vendor_id: trimmedVendor,
    make: group.make,
    inward_location: group.inward_location,
    deleted_count: matchingRows.length,
    total_pcs: totalPcs,
  };
}

export interface DeleteInwardResult {
  inward_id: string;
  ingot_batch_no: string;
  invoice_no: string;
  total_pcs: number;
}

export async function deleteInwardEntry(
  inwardId: string,
  deletedReason = ''
): Promise<DeleteInwardResult> {
  const trimmedId = inwardId?.trim();
  if (!trimmedId) {
    throw new DeleteValidationError('inward_id is required');
  }

  const alreadyDeleted = await readDeletedEntityIds('inward');
  const wasAlreadyArchived = alreadyDeleted.has(trimmedId);

  const inwardRows = await readSheet('inward_stock');
  const inwardRow = inwardRows.find((row) => row[INWARD_COL.inward_id] === trimmedId);
  if (!inwardRow) {
    // Row is gone from stock. If it was previously archived, the delete already
    // completed; otherwise the id simply does not exist.
    throw new DeleteValidationError(
      wasAlreadyArchived
        ? `Inward ${trimmedId} was already deleted`
        : `Inward bundle ${trimmedId} not found`
    );
  }
  // If we reach here the row is still present in stock. A leftover archive marker
  // means a previous delete failed midway — fall through and finish removing it.

  const inward = rowToInward(inwardRow);
  const issueRows = await readSheet('issues');
  const activeIssues = issueRows.filter((row) => row[0]).map((row) => rowToCanonicalIssue(row));
  const linkedIssues = activeIssues.filter((issue) => issue.inward_id === trimmedId);

  if (linkedIssues.length > 0) {
    const issuedTotal = sumIssuedPcsForInward(activeIssues, trimmedId);
    throw new DeleteValidationError(
      `Cannot delete bundle ${inward.ingot_batch_no}: ${linkedIssues.length} active issue(s) ` +
        `(${issuedTotal} pcs issued). Delete those issues first to restore stock, then retry.`
    );
  }

  assertInwardBalanceConsistent(inward, activeIssues);

  if (inward.balance_pcs !== inward.total_pcs) {
    throw new DeleteValidationError(
      `Cannot delete bundle ${inward.ingot_batch_no}: balance is ${inward.balance_pcs} of ` +
        `${inward.total_pcs} pcs. Only fully unissued bundles can be deleted.`
    );
  }

  const reversalNote =
    `Removed bundle from stock (${inward.total_pcs} pcs, invoice ${inward.invoice_no})`;

  // Remove the actual stock row first so a failure here never leaves a phantom
  // entry that is archived but still visible in the inward list.
  await deleteSheetRowById('inward_stock', INWARD_COL.inward_id, trimmedId);

  // Only archive once; a prior failed delete may have already written the marker.
  if (!wasAlreadyArchived) {
    await appendDeletedEntry([
      uuidv4(),
      'inward',
      inward.inward_id,
      new Date().toISOString(),
      deletedReason.trim(),
      reversalNote,
      JSON.stringify(inwardRowToRecord(inwardRow)),
    ]);
  }

  return {
    inward_id: inward.inward_id,
    ingot_batch_no: inward.ingot_batch_no,
    invoice_no: inward.invoice_no,
    total_pcs: inward.total_pcs,
  };
}
