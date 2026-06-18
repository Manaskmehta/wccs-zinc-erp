import { NextRequest, NextResponse } from 'next/server';
import { readSheet, appendRow } from '@/lib/sheets';
import { apiErrorResponse } from '@/lib/api-error';
import { v4 as uuidv4 } from 'uuid';
import { Plant } from '@/types';
import { dynamic, NO_CACHE_HEADERS, revalidate } from '@/lib/api-route';

export { dynamic, revalidate };

function rowToPlant(row: string[]): Plant {
  return {
    plant_id: row[0],
    plant_name: row[1],
    created_at: row[2],
  };
}

export async function GET() {
  try {
    const rows = await readSheet('plants');
    const plants = rows.filter((r) => r[0]).map(rowToPlant);
    return NextResponse.json({ plants }, { headers: NO_CACHE_HEADERS });
  } catch (err) {
    return apiErrorResponse('plants/GET', err, 'Failed to fetch plants');
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { plant_name } = body;
    if (!plant_name) return NextResponse.json({ error: 'plant_name required' }, { status: 400 });

    const plant_id = uuidv4();
    const created_at = new Date().toISOString();
    await appendRow('plants', [plant_id, plant_name, created_at]);
    return NextResponse.json({ success: true, plant_id });
  } catch (err) {
    return apiErrorResponse('plants/POST', err, 'Failed to add plant');
  }
}
