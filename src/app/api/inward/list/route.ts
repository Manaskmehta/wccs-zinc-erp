import { NextResponse } from 'next/server';
import { readSheet } from '@/lib/sheets';
import { apiErrorResponse } from '@/lib/api-error';
import { rowToInward } from '@/lib/inward';
import { dynamic, NO_CACHE_HEADERS, revalidate } from '@/lib/api-route';

export { dynamic, revalidate };

export async function GET() {
  try {
    const rows = await readSheet('inward_stock');
    const inward = rows.filter((r) => r[0]).map(rowToInward);
    return NextResponse.json({ inward }, { headers: NO_CACHE_HEADERS });
  } catch (err) {
    return apiErrorResponse('inward/list/GET', err, 'Failed to fetch inward stock');
  }
}
