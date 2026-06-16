/**
 * One-time migration: align sheet tabs with canonical schema.
 * - Renames clients tab → plants and updates plant headers
 * - Migrates inward_stock and issues to canonical column layout
 * - Renames issues client_id header → plant_id when needed
 *
 * Run: npm run migrate:sheet
 */
import { config } from 'dotenv';
import {
  EXPECTED_HEADERS,
  convertInwardRowWeightsToKg,
  convertIssueRowWeightsToKg,
  migrateInwardRow,
  migrateIssueRow,
  validateTabHeaders,
} from '../src/lib/sheet-schema';
import {
  clearSheetData,
  readSheetHeaders,
  readSheetWithHeaders,
  renameSheetTab,
  testSheetsConnection,
  writeSheetRange,
} from '../src/lib/sheets';

config();

type MigratableTab = 'inward_stock' | 'issues';

async function migratePlantsTab(): Promise<{ skipped: boolean; renamed: boolean }> {
  console.log('\n--- Migrating tab: plants (was clients) ---');

  const { sheetTabs } = await testSheetsConnection();
  let renamed = false;

  if (!sheetTabs.includes('plants') && sheetTabs.includes('clients')) {
    await renameSheetTab('clients', 'plants');
    console.log('Renamed sheet tab "clients" → "plants"');
    renamed = true;
  } else if (!sheetTabs.includes('plants') && !sheetTabs.includes('clients')) {
    console.log('Neither "plants" nor "clients" tab found — creating plants headers only if tab exists later.');
    return { skipped: true, renamed: false };
  }

  const headers = await readSheetHeaders('plants');
  console.log(`Current headers (${headers.length}):`, headers);

  const validation = validateTabHeaders('plants', headers);
  if (validation.ok) {
    console.log('Tab "plants" already has canonical headers — skipping.');
    return { skipped: true, renamed };
  }

  const newHeaders = [...EXPECTED_HEADERS.plants];
  await writeSheetRange('plants!A1', [newHeaders]);

  const afterValidation = validateTabHeaders('plants', newHeaders);
  console.log('Updated headers:', newHeaders);
  console.log('Header validation:', afterValidation);

  return { skipped: false, renamed };
}

async function fixIssuesPlantHeader(): Promise<{ skipped: boolean }> {
  console.log('\n--- Checking issues plant_id header ---');

  const headers = await readSheetHeaders('issues');
  const plantHeaderIndex = 4;
  const current = headers[plantHeaderIndex]?.trim().toLowerCase();

  if (current === 'plant_id') {
    console.log('issues header already uses plant_id — skipping.');
    return { skipped: true };
  }

  if (current !== 'client_id') {
    console.log(`issues column 5 is "${headers[plantHeaderIndex] ?? ''}" — no header rename needed.`);
    return { skipped: true };
  }

  const updated = [...headers];
  updated[plantHeaderIndex] = 'plant_id';
  await writeSheetRange('issues!A1', [updated]);
  console.log('Renamed issues header client_id → plant_id');
  return { skipped: false };
}

async function migrateTab(tab: MigratableTab) {
  console.log(`\n--- Migrating tab: ${tab} ---`);

  const { headers, rows } = await readSheetWithHeaders(tab);
  console.log(`Current headers (${headers.length}):`, headers);
  console.log(`Data rows: ${rows.length}`);

  const validation = validateTabHeaders(tab, headers);
  if (validation.ok) {
    console.log(`Tab "${tab}" already has canonical headers — skipping row migration.`);
    return { tab, skipped: true, migrated: 0 };
  }

  if (rows.length > 0) {
    console.log('Sample row BEFORE:', rows[0]);
  }

  const migrateFn = tab === 'inward_stock' ? migrateInwardRow : migrateIssueRow;
  const convertKgFn = tab === 'inward_stock' ? convertInwardRowWeightsToKg : convertIssueRowWeightsToKg;
  const migratedRows = rows.map(migrateFn).map(convertKgFn);
  const newHeaders = [...EXPECTED_HEADERS[tab]];

  if (migratedRows.length > 0) {
    console.log('Sample row AFTER:', migratedRows[0]);
  }

  await writeSheetRange(`${tab}!A1`, [newHeaders]);
  await clearSheetData(tab);

  if (migratedRows.length > 0) {
    await writeSheetRange(`${tab}!A2`, migratedRows);
  }

  const afterValidation = validateTabHeaders(tab, newHeaders);
  console.log(`Wrote ${migratedRows.length} rows with headers:`, newHeaders);
  console.log(`Header validation:`, afterValidation);

  return { skipped: false, migrated: migratedRows.length };
}

async function migrateWeightsToKg(tab: MigratableTab): Promise<{ skipped: boolean; converted: number }> {
  console.log(`\n--- Converting ${tab} weights to kg ---`);

  const { headers, rows } = await readSheetWithHeaders(tab);
  const headerValidation = validateTabHeaders(tab, headers);
  const convertKgFn = tab === 'inward_stock' ? convertInwardRowWeightsToKg : convertIssueRowWeightsToKg;
  const convertedRows = rows.map(convertKgFn);

  const weightsChanged = rows.some((row, i) =>
    JSON.stringify(row) !== JSON.stringify(convertedRows[i])
  );

  if (headerValidation.ok && !weightsChanged) {
    console.log(`Tab "${tab}" weights already in kg — skipping.`);
    return { skipped: true, converted: 0 };
  }

  const newHeaders = [...EXPECTED_HEADERS[tab]];
  await writeSheetRange(`${tab}!A1`, [newHeaders]);
  await clearSheetData(tab);
  if (convertedRows.length > 0) {
    await writeSheetRange(`${tab}!A2`, convertedRows);
  }

  console.log(`Converted ${convertedRows.length} rows to kg headers/values.`);
  return { skipped: false, converted: convertedRows.length };
}

async function main() {
  console.log('Starting Google Sheet schema migration...');
  console.log('Spreadsheet ID:', process.env.GOOGLE_SPREADSHEET_ID);

  const plantsResult = await migratePlantsTab();
  const issueHeaderResult = await fixIssuesPlantHeader();

  const results = [];
  results.push(await migrateTab('inward_stock'));
  results.push(await migrateTab('issues'));

  const weightResults = [];
  weightResults.push(await migrateWeightsToKg('inward_stock'));
  weightResults.push(await migrateWeightsToKg('issues'));

  console.log('\n=== Migration complete ===');
  if (plantsResult.renamed) {
    console.log('plants: renamed clients tab');
  }
  if (!plantsResult.skipped) {
    console.log('plants: headers updated');
  } else if (!plantsResult.renamed) {
    console.log('plants: already canonical');
  }
  if (!issueHeaderResult.skipped) {
    console.log('issues: plant_id header applied');
  }
  for (const r of results) {
    if (r.skipped) {
      console.log(`${r.tab}: already canonical`);
    } else {
      console.log(`${r.tab}: migrated ${r.migrated} rows`);
    }
  }
  for (const r of weightResults) {
    if (!r.skipped) {
      console.log(`weights: converted ${r.converted} rows to kg`);
    }
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
