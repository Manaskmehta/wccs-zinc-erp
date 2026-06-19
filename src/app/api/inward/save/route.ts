import { NextRequest, NextResponse } from 'next/server';
import { appendRows } from '@/lib/sheets';
import { apiErrorResponse } from '@/lib/api-error';
import { INWARD_IMPORT_LOCATIONS, INWARD_MAKES, INGOT_BATCH_PCS, validateBundleWeights } from '@/lib/inward';
import { v4 as uuidv4 } from 'uuid';
import { InwardImportLocation, InwardMake, PackingSlipRow } from '@/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { vendor_id, invoice_no, invoice_date, make, inward_location, rows } = body as {
      vendor_id: string;
      invoice_no: string;
      invoice_date: string;
      make: InwardMake;
      inward_location: InwardImportLocation;
      rows: PackingSlipRow[];
    };

    if (!vendor_id || !invoice_no || !make || !inward_location || !rows?.length) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (!INWARD_MAKES.includes(make)) {
      return NextResponse.json({ error: 'Invalid make' }, { status: 400 });
    }

    if (!INWARD_IMPORT_LOCATIONS.includes(inward_location)) {
      return NextResponse.json({ error: 'Invalid inward location' }, { status: 400 });
    }

    const weightError = validateBundleWeights(rows);
    if (weightError) {
      return NextResponse.json({ error: weightError }, { status: 400 });
    }

    const now = new Date().toISOString();
    const sheetRows = rows.map((row) => [
      uuidv4(),
      vendor_id,
      invoice_no,
      invoice_date,
      make,
      inward_location,
      row.batch_no,
      row.ingot_batch_no,
      row.net_qty_kg,
      row.gross_qty_kg,
      INGOT_BATCH_PCS,
      INGOT_BATCH_PCS,
      'IN_STOCK',
      now,
    ]);

    await appendRows('inward_stock', sheetRows);
    return NextResponse.json({ success: true, saved: sheetRows.length });
  } catch (err) {
    return apiErrorResponse('inward/save/POST', err, 'Failed to save inward');
  }
}
