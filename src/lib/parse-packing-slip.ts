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

export function parsePackingSlip(buffer: Buffer): ParsedPackingSlipRow[] {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });

  const rows: ParsedPackingSlipRow[] = [];

  for (const row of jsonData) {
    const srNo = String(row['Sr. No.'] ?? row['Sr No'] ?? row['sr_no'] ?? '').trim();
    const batchNo = String(row['Batch No.'] ?? row['Batch No'] ?? row['batch_no'] ?? '').trim();
    const bundleNo = String(
      row['Bundle No.'] ??
        row['Bundle No'] ??
        row['Bundle Number'] ??
        row['Ingot Batch'] ??
        row['Ingot Batch No'] ??
        row['ingot_batch_no'] ??
        ''
    ).trim();
    const netRaw = String(
      row['Net Quantity (kg)'] ??
        row['Net Qty (kg)'] ??
        row['Net Quantity'] ??
        row['Net Qty'] ??
        row['net_qty_kg'] ??
        ''
    ).trim();
    const grossRaw = String(
      row['Gross Quantity (kg)'] ??
        row['Gross Qty (kg)'] ??
        row['Gross Quantity'] ??
        row['Gross Qty'] ??
        row['gross_qty_kg'] ??
        ''
    ).trim();

    if (!bundleNo || bundleNo.toLowerCase() === 'to be confirmed' || !batchNo) continue;

    const netKg = parseWeightKg(netRaw);
    const grossKg = parseWeightKg(grossRaw);
    if (netKg === null || grossKg === null) continue;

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
