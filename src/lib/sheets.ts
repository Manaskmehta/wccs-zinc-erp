import { google } from 'googleapis';
import { getServiceAccountCredentials, getSpreadsheetId } from '@/lib/google-env';
import { INWARD_BALANCE_PCS_COL, INWARD_STATUS_COL, rowToCanonicalInward } from '@/lib/sheet-schema';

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
