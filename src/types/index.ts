export interface Vendor {
  vendor_id: string;
  vendor_name: string;
  gst_no: string;
  contact: string;
  created_at: string;
}

export interface Plant {
  plant_id: string;
  plant_name: string;
  created_at: string;
}

export type InwardMake = 'hzl' | 'kz' | 'yp';
export type InwardImportLocation = '13m' | '9';
export type InwardLocation = InwardImportLocation | 'rm-yard' | '4m';

export interface InwardStock {
  inward_id: string;
  vendor_id: string;
  invoice_no: string;
  invoice_date: string;
  make: InwardMake | '';
  inward_location: InwardLocation | '';
  batch_no: string;
  ingot_batch_no: string;
  net_qty_kg: string;
  gross_qty_kg: string;
  total_pcs: number;
  balance_pcs: number;
  status: 'IN_STOCK' | 'ISSUED';
  created_at: string;
}

export type IssueShift = 'Day' | 'Night';
export type IssueTime = 'opening' | 'shift-break' | 'closing';

export interface Issue {
  issue_id: string;
  shift: IssueShift | string;
  time: IssueTime | string;
  issue_date: string;
  plant_id: string;
  inward_id: string;
  ingot_batch_no: string;
  issued_pcs: number;
  gross_qty_kg: string;
  created_at: string;
}

export interface PackingSlipRow {
  sr_no: string;
  batch_no: string;
  ingot_batch_no: string;
  net_qty_kg: string;
  gross_qty_kg: string;
}
