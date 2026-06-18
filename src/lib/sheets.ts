import { google } from 'googleapis';
import { getServiceAccountCredentials, getSpreadsheetId } from '@/lib/google-env';
import {
  DELETED_ENTRIES_HEADERS,
  DELETED_ENTRIES_TAB,
  INWARD_BALANCE_PCS_COL,
  INWARD_STATUS_COL,
  rowToCanonicalInward,
} from '@/lib/sheet-schema';

function createSheetsClient() {
  const credentials = getServiceAccountCredentials();
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return google.sheets({ version: 'v4', auth });
}

function getClient() {
  return createSheetsClient();
}

export function getSpreadsheetIdForApi(): string {
  return getSpreadsheetId();
}

export async function readSheetHeaders(tabName: string): Promise<string[]> {
  const spreadsheetId = getSpreadsheetId();
  const sheetsClient = getClient();
  const res = await sheetsClient.spreadsheets.values.get({
    spreadsheetId,
    range: `${tabName}!1:1`,
  });
  return ((res.data.values as string[][]) ?? [])[0] ?? [];
}

export async function readSheetWithHeaders(tabName: string): Promise<{ headers: string[]; rows: string[][] }> {
  const spreadsheetId = getSpreadsheetId();
  const sheetsClient = getClient();
  const res = await sheetsClient.spreadsheets.values.get({
    spreadsheetId,
    range: `${tabName}!A1:Z`,
  });
  const all = (res.data.values as string[][]) ?? [];
  const headers = all[0] ?? [];
  const rows = all.slice(1).filter((r) => r[0]);
  return { headers, rows };
}

export async function writeSheetRange(range: string, values: unknown[][]): Promise<void> {
  await updateRange(range, values);
}

export async function clearSheetData(tabName: string): Promise<void> {
  const spreadsheetId = getSpreadsheetId();
  const sheetsClient = getClient();
  await sheetsClient.spreadsheets.values.clear({
    spreadsheetId,
    range: `${tabName}!A2:Z`,
  });
}

export async function readSheet(tabName: string): Promise<string[][]> {
  const spreadsheetId = getSpreadsheetId();
  console.log(`[sheets] readSheet tab="${tabName}" spreadsheetId="${spreadsheetId}"`);

  const sheetsClient = getClient();
  const res = await sheetsClient.spreadsheets.values.get({
    spreadsheetId,
    range: `${tabName}!A2:Z`,
  });

  const rows = (res.data.values as string[][]) ?? [];
  console.log(`[sheets] readSheet tab="${tabName}" rows=${rows.length}`);
  return rows;
}

export async function appendRow(tabName: string, values: unknown[]): Promise<void> {
  const spreadsheetId = getSpreadsheetId();
  console.log(`[sheets] appendRow tab="${tabName}" spreadsheetId="${spreadsheetId}"`);

  const sheetsClient = getClient();
  await sheetsClient.spreadsheets.values.append({
    spreadsheetId,
    range: `${tabName}!A1`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [values] },
  });
}

export async function appendRows(tabName: string, rows: unknown[][]): Promise<void> {
  const spreadsheetId = getSpreadsheetId();
  console.log(`[sheets] appendRows tab="${tabName}" count=${rows.length} spreadsheetId="${spreadsheetId}"`);

  const sheetsClient = getClient();
  await sheetsClient.spreadsheets.values.append({
    spreadsheetId,
    range: `${tabName}!A1`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: rows },
  });
}

export async function updateRange(range: string, values: unknown[][]): Promise<void> {
  const spreadsheetId = getSpreadsheetId();
  console.log(`[sheets] updateRange range="${range}" spreadsheetId="${spreadsheetId}"`);

  const sheetsClient = getClient();
  await sheetsClient.spreadsheets.values.update({
    spreadsheetId,
    range,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values },
  });
}

export async function findRowIndex(tabName: string, columnIndex: number, value: string): Promise<number> {
  const spreadsheetId = getSpreadsheetId();
  const sheetsClient = getClient();
  const res = await sheetsClient.spreadsheets.values.get({
    spreadsheetId,
    range: `${tabName}!A1:Z`,
  });
  const rows = res.data.values ?? [];
  const rowIndex = rows.findIndex((row) => row[columnIndex] === value);
  return rowIndex;
}

export async function markInwardAsIssued(inwardId: string): Promise<void> {
  await updateInwardAfterIssue(inwardId, Infinity);
}

export async function updateInwardAfterIssue(inwardId: string, issuedPcs: number): Promise<void> {
  const spreadsheetId = getSpreadsheetId();
  const sheetsClient = getClient();
  const res = await sheetsClient.spreadsheets.values.get({
    spreadsheetId,
    range: 'inward_stock!A1:Z',
  });
  const rows = res.data.values ?? [];
  const rowIndex = rows.findIndex((row) => row[0] === inwardId);
  if (rowIndex === -1) throw new Error(`inward_id ${inwardId} not found`);

  const sheetRow = rows[rowIndex] as string[];
  const inward = rowToCanonicalInward(sheetRow);
  const sheetRowNumber = rowIndex + 1;
  const pcsToIssue = issuedPcs === Infinity ? inward.balance_pcs : issuedPcs;
  const newBalance = Math.max(0, inward.balance_pcs - pcsToIssue);
  const newStatus = newBalance === 0 ? 'ISSUED' : 'IN_STOCK';

  await updateRange(`inward_stock!${INWARD_BALANCE_PCS_COL}${sheetRowNumber}`, [[newBalance]]);
  await updateRange(`inward_stock!${INWARD_STATUS_COL}${sheetRowNumber}`, [[newStatus]]);
}

/** Test connectivity and list sheet tab names (for /api/debug). */
export async function testSheetsConnection(): Promise<{
  spreadsheetTitle: string;
  sheetTabs: string[];
}> {
  const spreadsheetId = getSpreadsheetId();
  const sheetsClient = getClient();
  const res = await sheetsClient.spreadsheets.get({
    spreadsheetId,
    fields: 'properties.title,sheets.properties',
  });

  const spreadsheetTitle = res.data.properties?.title ?? '(unknown)';
  const sheetTabs =
    res.data.sheets
      ?.map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t)) ?? [];

  return { spreadsheetTitle, sheetTabs };
}

/** Rename a sheet tab by title (Google Sheets batchUpdate). */
async function getSheetId(tabName: string): Promise<number> {
  const spreadsheetId = getSpreadsheetId();
  const sheetsClient = getClient();
  const meta = await sheetsClient.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties',
  });

  const sheet = meta.data.sheets?.find((s) => s.properties?.title === tabName);
  const sheetId = sheet?.properties?.sheetId;
  if (sheetId == null) {
    throw new Error(`Sheet tab "${tabName}" not found`);
  }
  return sheetId;
}

/** Create tab with headers when missing (used for deleted_entries audit log). */
export async function ensureSheetTab(tabName: string, headers: readonly string[]): Promise<void> {
  const { sheetTabs } = await testSheetsConnection();
  if (!sheetTabs.includes(tabName)) {
    const spreadsheetId = getSpreadsheetId();
    const sheetsClient = getClient();
    await sheetsClient.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ addSheet: { properties: { title: tabName } } }],
      },
    });
    await writeSheetRange(`${tabName}!A1`, [[...headers]]);
    return;
  }

  const existingHeaders = await readSheetHeaders(tabName);
  if (existingHeaders.length === 0 || existingHeaders.every((h) => !h?.trim())) {
    await writeSheetRange(`${tabName}!A1`, [[...headers]]);
  }
}

export async function ensureDeletedEntriesTab(): Promise<void> {
  await ensureSheetTab(DELETED_ENTRIES_TAB, DELETED_ENTRIES_HEADERS);
}

export async function readDeletedEntityIds(entityType: 'inward' | 'issue'): Promise<Set<string>> {
  await ensureDeletedEntriesTab();
  const rows = await readSheet(DELETED_ENTRIES_TAB);
  const ids = new Set<string>();
  for (const row of rows) {
    if (row[1] === entityType && row[2]) {
      ids.add(row[2]);
    }
  }
  return ids;
}

export async function appendDeletedEntry(values: unknown[]): Promise<void> {
  await ensureDeletedEntriesTab();
  await appendRow(DELETED_ENTRIES_TAB, values);
}

export async function deleteSheetRowById(
  tabName: string,
  idColumnIndex: number,
  idValue: string
): Promise<void> {
  const spreadsheetId = getSpreadsheetId();
  const sheetsClient = getClient();
  const sheetId = await getSheetId(tabName);

  const res = await sheetsClient.spreadsheets.values.get({
    spreadsheetId,
    range: `${tabName}!A:Z`,
  });
  const rows = res.data.values ?? [];
  const rowIndex = rows.findIndex((row, index) => index > 0 && row[idColumnIndex] === idValue);
  if (rowIndex === -1) {
    throw new Error(`${idValue} not found in ${tabName}`);
  }

  await sheetsClient.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: rowIndex,
              endIndex: rowIndex + 1,
            },
          },
        },
      ],
    },
  });
}

export async function restoreInwardAfterIssueDelete(
  inwardId: string,
  issuedPcs: number
): Promise<{ balanceBefore: number; balanceAfter: number; statusAfter: 'IN_STOCK' | 'ISSUED' }> {
  return updateInwardBalanceAfterIssueChange(inwardId, issuedPcs);
}

export async function updateInwardBalanceAfterIssueChange(
  inwardId: string,
  pcsDelta: number
): Promise<{ balanceBefore: number; balanceAfter: number; statusAfter: 'IN_STOCK' | 'ISSUED' }> {
  const spreadsheetId = getSpreadsheetId();
  const sheetsClient = getClient();
  const res = await sheetsClient.spreadsheets.values.get({
    spreadsheetId,
    range: 'inward_stock!A1:Z',
  });
  const rows = res.data.values ?? [];
  const rowIndex = rows.findIndex((row, index) => index > 0 && row[0] === inwardId);
  if (rowIndex === -1) throw new Error(`inward_id ${inwardId} not found`);

  const sheetRow = rows[rowIndex] as string[];
  const inward = rowToCanonicalInward(sheetRow);
  const sheetRowNumber = rowIndex + 1;
  const balanceBefore = inward.balance_pcs;
  const balanceAfter = Math.min(inward.total_pcs, Math.max(0, inward.balance_pcs + pcsDelta));
  const statusAfter: 'IN_STOCK' | 'ISSUED' = balanceAfter === 0 ? 'ISSUED' : 'IN_STOCK';

  await updateRange(`inward_stock!${INWARD_BALANCE_PCS_COL}${sheetRowNumber}`, [[balanceAfter]]);
  await updateRange(`inward_stock!${INWARD_STATUS_COL}${sheetRowNumber}`, [[statusAfter]]);

  return { balanceBefore, balanceAfter, statusAfter };
}

export async function setInwardBalanceAndStatus(
  inwardId: string,
  balancePcs: number,
  status: 'IN_STOCK' | 'ISSUED'
): Promise<void> {
  const spreadsheetId = getSpreadsheetId();
  const sheetsClient = getClient();
  const res = await sheetsClient.spreadsheets.values.get({
    spreadsheetId,
    range: 'inward_stock!A1:Z',
  });
  const rows = res.data.values ?? [];
  const rowIndex = rows.findIndex((row, index) => index > 0 && row[0] === inwardId);
  if (rowIndex === -1) throw new Error(`inward_id ${inwardId} not found`);

  const sheetRowNumber = rowIndex + 1;
  await updateRange(`inward_stock!${INWARD_BALANCE_PCS_COL}${sheetRowNumber}`, [[balancePcs]]);
  await updateRange(`inward_stock!${INWARD_STATUS_COL}${sheetRowNumber}`, [[status]]);
}

export async function renameSheetTab(oldTitle: string, newTitle: string): Promise<void> {
  const spreadsheetId = getSpreadsheetId();
  const sheetsClient = getClient();
  const meta = await sheetsClient.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties',
  });

  const sheet = meta.data.sheets?.find((s) => s.properties?.title === oldTitle);
  const sheetId = sheet?.properties?.sheetId;
  if (sheetId == null) {
    throw new Error(`Sheet tab "${oldTitle}" not found`);
  }

  await sheetsClient.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          updateSheetProperties: {
            properties: { sheetId, title: newTitle },
            fields: 'title',
          },
        },
      ],
    },
  });
}
