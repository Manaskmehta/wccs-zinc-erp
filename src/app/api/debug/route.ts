import { NextResponse } from 'next/server';
import { getGoogleEnvStatus } from '@/lib/google-env';
import { logApiError } from '@/lib/api-error';
import { readSheet, readSheetHeaders, testSheetsConnection } from '@/lib/sheets';
import { EXPECTED_HEADERS, SHEET_TABS, type SheetTab, validateTabHeaders } from '@/lib/sheet-schema';
import { dynamic, revalidate } from '@/lib/api-route';

export { dynamic, revalidate };

interface DebugResult {
  ok: boolean;
  env: Record<string, unknown>;
  requiredTabs: string[];
  missingTabs: string[];
  tabRowCounts: Record<string, number | string>;
  tabHeaders: Record<string, string[]>;
  headerValidation: Record<string, { ok: boolean; missing: string[]; extra: string[] }>;
  connection: { spreadsheetTitle: string; sheetTabs: string[] } | null;
  errors: string[];
}

export async function GET() {
  const env = getGoogleEnvStatus();
  const result: DebugResult = {
    ok: false,
    env: {
      ...env,
      serviceAccountEmailValue: env.serviceAccountEmail
        ? process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim()
        : null,
      spreadsheetIdValue: env.spreadsheetId ? process.env.GOOGLE_SPREADSHEET_ID?.trim() : null,
    },
    requiredTabs: [...SHEET_TABS],
    missingTabs: [],
    tabRowCounts: {},
    tabHeaders: {},
    headerValidation: {},
    connection: null,
    errors: [],
  };

  if (!env.allPresent) {
    const missing: string[] = [];
    if (!env.serviceAccountEmail) missing.push('GOOGLE_SERVICE_ACCOUNT_EMAIL');
    if (!env.privateKey) missing.push('GOOGLE_PRIVATE_KEY');
    if (!env.spreadsheetId) missing.push('GOOGLE_SPREADSHEET_ID');
    result.errors = [
      `Missing env vars: ${missing.join(', ')}. Create .env.local from .env.local.example and restart dev server.`,
    ];
    console.error('[API debug] Env check failed:', result.errors);
    return NextResponse.json(result, { status: 503 });
  }

  if (!env.privateKeyLooksValid) {
    result.errors = [
      'GOOGLE_PRIVATE_KEY is set but does not look like a valid PEM key. Use \\n for line breaks inside quotes.',
    ];
    console.error('[API debug] Invalid private key format');
    return NextResponse.json(result, { status: 503 });
  }

  try {
    const connection = await testSheetsConnection();
    result.connection = connection;
    result.missingTabs = SHEET_TABS.filter((tab) => !connection.sheetTabs.includes(tab));

    let headersValid = true;

    for (const tab of SHEET_TABS) {
      if (!connection.sheetTabs.includes(tab)) {
        result.tabRowCounts[tab] = 'tab not found';
        result.tabHeaders[tab] = [];
        result.headerValidation[tab] = { ok: false, missing: [...EXPECTED_HEADERS[tab]], extra: [] };
        headersValid = false;
        continue;
      }
      try {
        const headers = await readSheetHeaders(tab);
        result.tabHeaders[tab] = headers;
        const validation = validateTabHeaders(tab as SheetTab, headers);
        result.headerValidation[tab] = validation;
        if (!validation.ok) headersValid = false;

        const rows = await readSheet(tab);
        result.tabRowCounts[tab] = rows.length;
      } catch (err) {
        logApiError(`debug/read/${tab}`, err);
        result.tabRowCounts[tab] = `read failed: ${err instanceof Error ? err.message : String(err)}`;
        headersValid = false;
      }
    }

    result.ok = result.missingTabs.length === 0 && headersValid;
    if (result.missingTabs.length > 0) {
      result.errors.push(`Missing sheet tabs: ${result.missingTabs.join(', ')}`);
    }
    for (const tab of SHEET_TABS) {
      const v = result.headerValidation[tab];
      if (v && !v.ok) {
        result.errors.push(
          `${tab} headers mismatch — missing: [${v.missing.join(', ')}], extra: [${v.extra.join(', ')}]`
        );
      }
    }

    console.log('[API debug] Connection OK:', {
      spreadsheet: connection.spreadsheetTitle,
      tabs: connection.sheetTabs,
      rowCounts: result.tabRowCounts,
      headerValidation: result.headerValidation,
    });

    return NextResponse.json(result);
  } catch (err) {
    logApiError('debug/connection', err);
    result.errors = [err instanceof Error ? err.message : String(err)];
    return NextResponse.json(result, { status: 500 });
  }
}
