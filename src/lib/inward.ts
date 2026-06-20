import { InwardImportLocation, InwardLocation, InwardMake, InwardStock } from '@/types';
import { rowToCanonicalInward } from '@/lib/sheet-schema';
import { isNumericWeight, parseNumericWeight, formatWeightKg } from '@/lib/format';

export { INGOT_BATCH_PCS } from '@/lib/sheet-schema';

export const INWARD_MAKES: InwardMake[] = ['hzl', 'kz', 'yp'];

export const INWARD_LOCATIONS: InwardLocation[] = ['13m', '9', 'rm-yard', '4m'];

export const INWARD_IMPORT_LOCATIONS: InwardImportLocation[] = ['13m', '9'];

export const INWARD_IMPORT_LOCATION_ITEMS: { value: InwardImportLocation; label: string }[] = [
  { value: '13m', label: '13 mtr' },
  { value: '9', label: '9 mtr' },
];

export type InwardImportGroup = Pick<
  InwardStock,
  'invoice_no' | 'vendor_id' | 'make' | 'inward_location' | 'created_at'
>;

export function inwardImportGroupKey(row: InwardImportGroup): string {
  return `${row.invoice_no}::${row.vendor_id}::${row.make}::${row.inward_location}::${row.created_at}`;
}

export function matchesInwardImportGroup(row: InwardImportGroup, group: InwardImportGroup): boolean {
  return inwardImportGroupKey(row) === inwardImportGroupKey(group);
}

export function rowToInward(row: string[]): InwardStock {
  const canonical = rowToCanonicalInward(row);
  const make = canonical.make?.toLowerCase();
  const location = canonical.inward_location;

  return {
    inward_id: canonical.inward_id,
    vendor_id: canonical.vendor_id,
    invoice_no: canonical.invoice_no,
    invoice_date: canonical.invoice_date,
    make: INWARD_MAKES.includes(make as InwardMake) ? (make as InwardMake) : '',
    inward_location: INWARD_LOCATIONS.includes(location as InwardLocation)
      ? (location as InwardLocation)
      : '',
    batch_no: canonical.batch_no,
    ingot_batch_no: canonical.ingot_batch_no,
    net_qty_kg: canonical.net_qty_kg,
    gross_qty_kg: canonical.gross_qty_kg,
    total_pcs: canonical.total_pcs,
    balance_pcs: canonical.balance_pcs,
    status: canonical.status,
    created_at: canonical.created_at,
  };
}

export function hasAvailableStock(row: InwardStock): boolean {
  return row.balance_pcs > 0;
}

export const BUNDLE_GROSS_WEIGHT_MIN_KG = 800;
export const BUNDLE_GROSS_WEIGHT_MAX_KG = 1200;

export function isValidBundleGrossWeight(grossKg: string): boolean {
  const kg = parseNumericWeight(grossKg);
  if (kg === null) return false;
  return kg >= BUNDLE_GROSS_WEIGHT_MIN_KG && kg <= BUNDLE_GROSS_WEIGHT_MAX_KG;
}

export function validateBundleWeights(
  rows: { ingot_batch_no: string; net_qty_kg: string; gross_qty_kg: string }[]
): string | null {
  for (const row of rows) {
    if (!isNumericWeight(row.net_qty_kg)) {
      return `Bundle ${row.ingot_batch_no}: net weight must be a numeric value in kg`;
    }
    if (!isNumericWeight(row.gross_qty_kg)) {
      return `Bundle ${row.ingot_batch_no}: gross weight must be a numeric value in kg`;
    }
    const kg = parseNumericWeight(row.gross_qty_kg)!;
    if (kg < BUNDLE_GROSS_WEIGHT_MIN_KG || kg > BUNDLE_GROSS_WEIGHT_MAX_KG) {
      return `Bundle ${row.ingot_batch_no}: gross weight ${formatWeightKg(kg)} kg is outside ${BUNDLE_GROSS_WEIGHT_MIN_KG}–${BUNDLE_GROSS_WEIGHT_MAX_KG} kg range`;
    }
  }
  return null;
}
