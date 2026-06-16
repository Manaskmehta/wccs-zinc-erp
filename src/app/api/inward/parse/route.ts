import { NextRequest, NextResponse } from 'next/server';
import { parsePackingSlip } from '@/lib/parse-packing-slip';
import { apiErrorResponse } from '@/lib/api-error';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File;
    if (!file) return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });

    const buffer = Buffer.from(await file.arrayBuffer());
    const rows = parsePackingSlip(buffer);

    return NextResponse.json({ rows, total: rows.length });
  } catch (err) {
    return apiErrorResponse('inward/parse/POST', err, 'Failed to parse file');
  }
}
