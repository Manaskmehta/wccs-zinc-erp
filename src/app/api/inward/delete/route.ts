import { NextRequest, NextResponse } from 'next/server';
import { DeleteValidationError, deleteInwardEntry } from '@/lib/delete-entries';
import { apiErrorResponse } from '@/lib/api-error';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const inwardId = typeof body.inward_id === 'string' ? body.inward_id.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason : '';

    if (!inwardId) {
      return NextResponse.json({ error: 'inward_id is required' }, { status: 400 });
    }

    const result = await deleteInwardEntry(inwardId, reason);

    return NextResponse.json({
      success: true,
      deleted: result,
      message: `Inward bundle ${result.ingot_batch_no} deleted from stock (${result.total_pcs} pcs).`,
    });
  } catch (err) {
    if (err instanceof DeleteValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return apiErrorResponse('inward/delete/POST', err, 'Failed to delete inward bundle');
  }
}
