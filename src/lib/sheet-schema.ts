import { normalizeSheetWeightToKg } from '@/lib/format';

export const INGOT_BATCH_PCS = 40;

export const SHEET_TABS = ['vendors', 'plants', 'inward_stock', 'issues'] as const;
export type SheetTab = (typeof SHEET_TABS)[number];

/** Append-only audit tab for voided inward/issue rows */
export const DELETED_ENTRIES_TAB = 'deleted_entries' as const;
export type DeletedEntityType = 'inward' | 'issue';

export const DELETED_ENTRIES_HEADERS = [
  'delete_id',
  'entity_type',
  'entity_id',
  'deleted_at',
  'deleted_reason',
  'reversal_note',
  'original_data',
] as const;

export const EXPECTED_HEADERS: Record<SheetTab, readonly string[]> = {
  vendors: ['vendor_id', 'vendor_name', 'gst_no', 'contact', 'created_at'],
  plants: ['plant_id', 'plant_name', 'created_at'],
  inward_stock: [
    'inward_id',
    'vendor_id',
    'invoice_no',
    'invoice_date',
    'make',
    'inward_location',
    'batch_no',
    'ingot_batch_no',
    'net_qty_kg',
    'gross_qty_kg',
    'total_pcs',
    'balance_pcs',
    'status',
    'created_at',
  ],
  issues: [
    'issue_id',
    'shift',
    'time',
    'issue_date',
    'plant_id',
    'inward_id',
    'ingot_batch_no',
    'issued_pcs',
    'gross_qty_kg',
    'created_at',
  ],
};

/** Column indices for canonical inward_stock format */
export const INWARD_COL = {
  inward_id: 0,
  vendor_id: 1,
  invoice_no: 2,
  invoice_date: 3,
  make: 4,
  inward_location: 5,
  batch_no: 6,
  ingot_batch_no: 7,
  net_qty_kg: 8,
  gross_qty_kg: 9,
  total_pcs: 10,
  balance_pcs: 11,
  status: 12,
  created_at: 13,
} as const;

/** Column letters for canonical inward_stock updates */
export const INWARD_STATUS_COL = 'M';
export const INWARD_BALANCE_PCS_COL = 'L';

export function colIndexToLetter(index: number): string {
  if (index < 0 || index > 25) {
    throw new Error(`Column index out of range: ${index}`);
  }
  return String.fromCharCode(65 + index);
}

/** Column indices for canonical issues format */
export const ISSUE_COL = {
  issue_id: 0,
  shift: 1,
  time: 2,
  issue_date: 3,
  plant_id: 4,
  inward_id: 5,
  ingot_batch_no: 6,
  issued_pcs: 7,
  gross_qty_kg: 8,
  created_at: 9,
} as const;

/** Legacy inward_stock: 10 columns without make/location/pcs */
const LEGACY_INWARD_HEADERS = [
  'inward_id',
  'vendor_id',
  'invoice_no',
  'invoice_date',
  'batch_no',
  'ingot_batch_no',
  'net_qty_mt',
  'gross_qty_mt',
  'status',
  'created_at',
];

/** Legacy issues: 9 columns with issue_invoice_no and dept_id */
const LEGACY_ISSUE_HEADERS = [
  'issue_id',
  'issue_invoice_no',
  'issue_date',
  'client_id',
  'dept_id',
  'inward_id',
  'ingot_batch_no',
  'gross_qty_mt',
  'created_at',
];

export interface HeaderValidation {
  ok: boolean;
  missing: string[];
  extra: string[];
}

export function validateTabHeaders(tab: SheetTab, actual: string[]): HeaderValidation {
  const expected = [...EXPECTED_HEADERS[tab]];
  const actualNorm = actual.map((h) => h.trim().toLowerCase());
  const expectedNorm = expected.map((h) => h.toLowerCase());

  const missing = expected.filter((h) => !actualNorm.includes(h.toLowerCase()));
  const extra = actual.filter((h) => h && !expectedNorm.includes(h.trim().toLowerCase()));

  return {
    ok: missing.length === 0 && extra.length === 0 && actualNorm.length === expectedNorm.length,
    missing,
    extra,
  };
}

export function headersMatch(actual: string[], expected: readonly string[]): boolean {
  if (actual.length !== expected.length) return false;
  return expected.every((h, i) => actual[i]?.trim().toLowerCase() === h.toLowerCase());
}

export function isCanonicalInwardHeaders(headers: string[]): boolean {
  return headersMatch(headers, EXPECTED_HEADERS.inward_stock);
}

export function isCanonicalIssueHeaders(headers: string[]): boolean {
  return headersMatch(headers, EXPECTED_HEADERS.issues);
}

export function isLegacyInwardHeaders(headers: string[]): boolean {
  return headersMatch(headers, LEGACY_INWARD_HEADERS);
}

export function isLegacyIssueHeaders(headers: string[]): boolean {
  return headersMatch(headers, LEGACY_ISSUE_HEADERS);
}

/** Migrate legacy 10-column inward row to canonical 14-column format */
export function isCanonicalInwardRow(row: string[]): boolean {
  const totalPcs = Number(row[INWARD_COL.total_pcs]);
  const balancePcs = Number(row[INWARD_COL.balance_pcs]);
  return (
    row.length >= EXPECTED_HEADERS.inward_stock.length &&
    Number.isFinite(totalPcs) &&
    totalPcs > 0 &&
    Number.isFinite(balancePcs) &&
    balancePcs >= 0 &&
    (row[INWARD_COL.status] === 'IN_STOCK' || row[INWARD_COL.status] === 'ISSUED')
  );
}

export function migrateInwardRow(row: string[]): string[] {
  if (isCanonicalInwardRow(row)) {
    return EXPECTED_HEADERS.inward_stock.map((_, i) => row[i] ?? '');
  }

  const status = row[8] ?? 'IN_STOCK';
  const balancePcs = status === 'IN_STOCK' ? String(INGOT_BATCH_PCS) : '0';

  return [
    row[0] ?? '',
    row[1] ?? '',
    row[2] ?? '',
    row[3] ?? '',
    '',
    '',
    row[4] ?? '',
    row[5] ?? '',
    row[6] ?? '',
    row[7] ?? '',
    String(INGOT_BATCH_PCS),
    balancePcs,
    status,
    row[9] ?? '',
  ];
}

const VALID_SHIFTS = ['Day', 'Night'] as const;

function isCanonicalIssueRow(row: string[]): boolean {
  return (
    row.length >= EXPECTED_HEADERS.issues.length &&
    VALID_SHIFTS.includes(row[1] as (typeof VALID_SHIFTS)[number])
  );
}

function isLegacyIssueWithDeptRow(row: string[]): boolean {
  return row.length >= 9 && row[4]?.length === 36 && row[5]?.length === 36;
}

/** Migrate legacy issue row to canonical 10-column format */
export function migrateIssueRow(row: string[]): string[] {
  if (isCanonicalIssueRow(row)) {
    return EXPECTED_HEADERS.issues.map((_, i) => row[i] ?? '');
  }

  if (isLegacyIssueWithDeptRow(row)) {
    return [
      row[0] ?? '',
      'Day',
      'opening',
      row[2] ?? '',
      row[3] ?? '',
      row[5] ?? '',
      row[6] ?? '',
      String(INGOT_BATCH_PCS),
      row[7] ?? '',
      row[8] ?? '',
    ];
  }

  return [
    row[0] ?? '',
    'Day',
    'opening',
    row[2] ?? '',
    row[3] ?? '',
    row[4] ?? '',
    row[5] ?? '',
    String(INGOT_BATCH_PCS),
    row[6] ?? '',
    row[7] ?? '',
  ];
}

export function convertInwardRowWeightsToKg(row: string[]): string[] {
  const next = [...row];
  next[INWARD_COL.net_qty_kg] = normalizeSheetWeightToKg(next[INWARD_COL.net_qty_kg] ?? '');
  next[INWARD_COL.gross_qty_kg] = normalizeSheetWeightToKg(next[INWARD_COL.gross_qty_kg] ?? '');
  return next;
}

export function convertIssueRowWeightsToKg(row: string[]): string[] {
  const next = [...row];
  next[ISSUE_COL.gross_qty_kg] = normalizeSheetWeightToKg(next[ISSUE_COL.gross_qty_kg] ?? '');
  return next;
}

export function rowToCanonicalInward(row: string[]): {
  inward_id: string;
  vendor_id: string;
  invoice_no: string;
  invoice_date: string;
  make: string;
  inward_location: string;
  batch_no: string;
  ingot_batch_no: string;
  net_qty_kg: string;
  gross_qty_kg: string;
  total_pcs: number;
  balance_pcs: number;
  status: 'IN_STOCK' | 'ISSUED';
  created_at: string;
} {
  const r = isCanonicalInwardRow(row) ? row : migrateInwardRow(row);

  return {
    inward_id: r[INWARD_COL.inward_id],
    vendor_id: r[INWARD_COL.vendor_id],
    invoice_no: r[INWARD_COL.invoice_no],
    invoice_date: r[INWARD_COL.invoice_date],
    make: r[INWARD_COL.make],
    inward_location: r[INWARD_COL.inward_location],
    batch_no: r[INWARD_COL.batch_no],
    ingot_batch_no: r[INWARD_COL.ingot_batch_no],
    net_qty_kg: normalizeSheetWeightToKg(r[INWARD_COL.net_qty_kg]),
    gross_qty_kg: normalizeSheetWeightToKg(r[INWARD_COL.gross_qty_kg]),
    total_pcs: Number(r[INWARD_COL.total_pcs]) || INGOT_BATCH_PCS,
    balance_pcs: Number(r[INWARD_COL.balance_pcs]) ?? 0,
    status: r[INWARD_COL.status] as 'IN_STOCK' | 'ISSUED',
    created_at: r[INWARD_COL.created_at],
  };
}

export function rowToCanonicalIssue(row: string[]): {
  issue_id: string;
  shift: string;
  time: string;
  issue_date: string;
  plant_id: string;
  inward_id: string;
  ingot_batch_no: string;
  issued_pcs: number;
  gross_qty_kg: string;
  created_at: string;
} {
  const r = isCanonicalIssueRow(row) ? row : migrateIssueRow(row);

  return {
    issue_id: r[ISSUE_COL.issue_id],
    shift: r[ISSUE_COL.shift],
    time: r[ISSUE_COL.time],
    issue_date: r[ISSUE_COL.issue_date],
    plant_id: r[ISSUE_COL.plant_id],
    inward_id: r[ISSUE_COL.inward_id],
    ingot_batch_no: r[ISSUE_COL.ingot_batch_no],
    issued_pcs: Number(r[ISSUE_COL.issued_pcs]) || INGOT_BATCH_PCS,
    gross_qty_kg: normalizeSheetWeightToKg(r[ISSUE_COL.gross_qty_kg]),
    created_at: r[ISSUE_COL.created_at],
  };
}
