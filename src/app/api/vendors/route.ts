import { NextRequest, NextResponse } from 'next/server';
import { readSheet, appendRow } from '@/lib/sheets';
import { apiErrorResponse } from '@/lib/api-error';
import { v4 as uuidv4 } from 'uuid';
import { Vendor } from '@/types';
import { dynamic, NO_CACHE_HEADERS, revalidate } from '@/lib/api-route';

export { dynamic, revalidate };

function rowToVendor(row: string[]): Vendor {
  return {
    vendor_id: row[0],
    vendor_name: row[1],
    gst_no: row[2],
    contact: row[3],
    created_at: row[4],
  };
}

export async function GET() {
  try {
    const rows = await readSheet('vendors');
    const vendors = rows.filter((r) => r[0]).map(rowToVendor);
    return NextResponse.json({ vendors }, { headers: NO_CACHE_HEADERS });
  } catch (err) {
    return apiErrorResponse('vendors/GET', err, 'Failed to fetch vendors');
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { vendor_name, gst_no, contact } = body;
    if (!vendor_name) return NextResponse.json({ error: 'vendor_name required' }, { status: 400 });

    const vendor_id = uuidv4();
    const created_at = new Date().toISOString();
    await appendRow('vendors', [vendor_id, vendor_name, gst_no ?? '', contact ?? '', created_at]);
    return NextResponse.json({ success: true, vendor_id });
  } catch (err) {
    return apiErrorResponse('vendors/POST', err, 'Failed to add vendor');
  }
}
