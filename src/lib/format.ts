const DISPLAY_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

export function toDisplayDate(date: Date): string {
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

export function todayDisplayDate(): string {
  return toDisplayDate(new Date());
}

export function parseDateValue(value: string): Date | null {
  if (!value?.trim()) return null;

  const displayMatch = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (displayMatch) {
    const day = Number(displayMatch[1]);
    const month = Number(displayMatch[2]);
    const year = Number(displayMatch[3]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) {
      return date;
    }
    return null;
  }

  const isoMatch = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) {
      return date;
    }
    return null;
  }

  const fallback = new Date(value);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export function formatDate(value: string): string {
  if (!value) return '—';
  const parsed = parseDateValue(value);
  if (!parsed) return value;
  return toDisplayDate(parsed);
}

export function isValidDisplayDate(value: string): boolean {
  return DISPLAY_DATE_RE.test(value.trim()) && parseDateValue(value) !== null;
}

export function toIsoDateInputValue(displayDate: string): string {
  const parsed = parseDateValue(displayDate);
  if (!parsed) return '';
  const month = (parsed.getMonth() + 1).toString().padStart(2, '0');
  const day = parsed.getDate().toString().padStart(2, '0');
  return `${parsed.getFullYear()}-${month}-${day}`;
}

export function compareDateStrings(a: string, b: string): number {
  const dateA = parseDateValue(a);
  const dateB = parseDateValue(b);
  if (!dateA && !dateB) return 0;
  if (!dateA) return -1;
  if (!dateB) return 1;
  return dateB.getTime() - dateA.getTime();
}

const NUMERIC_WEIGHT_RE = /^-?\d+(\.\d+)?$/;

export function parseNumericWeight(value: string | number): number | null {
  const cleaned = String(value).trim().replace(/,/g, '');
  if (!cleaned || !NUMERIC_WEIGHT_RE.test(cleaned)) return null;
  const n = parseFloat(cleaned);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export function isNumericWeight(value: string): boolean {
  return parseNumericWeight(value) !== null;
}

/** Convert legacy MT sheet values (< 100) to kg; leave kg values as-is. */
export function normalizeSheetWeightToKg(value: string): string {
  const n = parseNumericWeight(value);
  if (n === null) return '0';
  const kg = n > 0 && n < 100 ? n * 1000 : n;
  return formatWeightKg(kg);
}

export function formatWeightKg(value: string | number): string {
  const n = typeof value === 'number' ? value : parseNumericWeight(String(value));
  if (n === null) return '0';
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2).replace(/\.?0+$/, '');
}

export function sumGrossKg(rows: { gross_qty_kg: string }[]): string {
  const total = rows.reduce((sum, r) => sum + (parseNumericWeight(r.gross_qty_kg) ?? 0), 0);
  return formatWeightKg(total);
}

export function calcPartialWeightKg(fullQtyKg: string, pcs: number, totalPcs: number): string {
  const full = parseNumericWeight(fullQtyKg) ?? 0;
  if (!totalPcs || totalPcs <= 0) return '0';
  return formatWeightKg((full * pcs) / totalPcs);
}

export function sumIssuedPcs(rows: { issued_pcs: number }[]): number {
  return rows.reduce((sum, r) => sum + (r.issued_pcs || 0), 0);
}

export function formatIssueTime(time: string): string {
  if (time === 'opening') return 'Opening';
  if (time === 'shift-break') return 'Shift Break';
  if (time === 'closing') return 'Closing';
  return time || '—';
}

export function formatMake(make: string): string {
  if (!make) return '—';
  return make.toUpperCase();
}

const INWARD_LOCATION_LABELS: Record<string, string> = {
  'rm-yard': 'RM Yard',
  '13m': '13 mtr',
  '4m': '4 m',
  '9': '9 mtr',
};

export function formatInwardLocation(location: string): string {
  if (!location) return '—';
  return INWARD_LOCATION_LABELS[location] ?? location;
}
