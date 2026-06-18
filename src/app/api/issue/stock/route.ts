import { NextRequest, NextResponse } from 'next/server';
import { readSheet } from '@/lib/sheets';
import { apiErrorResponse } from '@/lib/api-error';
import { hasAvailableStock, rowToInward } from '@/lib/inward';
import { calcPartialWeightKg } from '@/lib/format';
import { dynamic, NO_CACHE_HEADERS, revalidate } from '@/lib/api-route';

export { dynamic, revalidate };

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const filterIngot = searchParams.get('ingot_batch_no') ?? '';
    const filterGross = searchParams.get('gross_qty_kg') ?? searchParams.get('gross_qty_mt') ?? '';

    const rows = await readSheet('inward_stock');
    let stock = rows.filter((r) => r[0]).map(rowToInward).filter(hasAvailableStock);

    if (filterIngot) stock = stock.filter((r) => r.ingot_batch_no.toLowerCase().includes(filterIngot.toLowerCase()));
    if (filterGross) {
      stock = stock.filter(
        (r) =>
          r.gross_qty_kg.includes(filterGross) ||
          calcPartialWeightKg(r.gross_qty_kg, r.balance_pcs, r.total_pcs).includes(filterGross)
      );
    }

    return NextResponse.json({ stock }, { headers: NO_CACHE_HEADERS });
  } catch (err) {
    return apiErrorResponse('issue/stock/GET', err, 'Failed to fetch stock');
  }
}
