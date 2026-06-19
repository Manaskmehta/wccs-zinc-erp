import * as XLSX from 'xlsx';
import { formatWeightKg, isNumericWeight, parseNumericWeight } from '@/lib/format';

export interface ParsedPackingSlipRow {
  sr_no: string;
  batch_no: string;
  ingot_batch_no: string;
  net_qty_kg: string;
  gross_qty_kg: string;
}

function parseWeightKg(raw: string): string | null {
  if (!isNumericWeight(raw)) return null;
  const n = parseNumericWeight(raw)!;
  const kg = n > 0 && n < 100 ? n * 1000 : n;
  return formatWeightKg(kg);
}

function readCell(row: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value).trim();
    }
  }
  return '';
}

export function parsePackingSlip(buffer: Buffer): ParsedPackingSlipRow[] {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });

  const rows: ParsedPackingSlipRow[] = [];

  for (const row of jsonData) {
    const srNo = readCell(row, ['Sr. No.', 'Sr No', 'sr_no']);
    const batchNo = readCell(row, ['Batch No.', 'Batch No', 'batch_no']);
    const bundleNo = readCell(row, [
      'Bundle No.',
      'Bundle No',
      'Bundle Number',
      'Ingot Batch',
      'Ingot Batch No',
      'ingot_batch_no',
    ]);
    const netRaw = readCell(row, [
      'Net Quantity (kg)',
      'Net Qty (kg)',
      'Net Quantity',
      'Net Qty',
      'net_qty_kg',
    ]);
    const grossRaw = readCell(row, [
      'Gross Quantity (kg)',
      'Gross Qty (kg)',
      'Gross Quantity',
      'Gross Qty',
      'gross_qty_kg',
    ]);

    if (!batchNo || !bundleNo || bundleNo.toLowerCase() === 'to be confirmed') continue;

    const netKg = parseWeightKg(netRaw);
    if (netKg === null) continue;

    const grossKg = grossRaw ? parseWeightKg(grossRaw) : netKg;
    if (grossKg === null) continue;

    rows.push({
      sr_no: srNo,
      batch_no: batchNo,
      ingot_batch_no: bundleNo,
      net_qty_kg: netKg,
      gross_qty_kg: grossKg,
    });
  }

  return rows;
}
