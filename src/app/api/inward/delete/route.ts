import { NextRequest, NextResponse } from 'next/server';
import { DeleteValidationError, deleteInwardInvoiceGroup } from '@/lib/delete-entries';
import { apiErrorResponse } from '@/lib/api-error';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const invoiceNo = typeof body.invoice_no === 'string' ? body.invoice_no.trim() : '';
    const vendorId = typeof body.vendor_id === 'string' ? body.vendor_id.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason : '';

    if (!invoiceNo || !vendorId) {
      return NextResponse.json({ error: 'invoice_no and vendor_id are required' }, { status: 400 });
    }

    const result = await deleteInwardInvoiceGroup(invoiceNo, vendorId, reason);

    return NextResponse.json({
      success: true,
      deleted: result,
      message:
        `Inward invoice ${result.invoice_no} deleted — ` +
        `${result.deleted_count} bundle${result.deleted_count !== 1 ? 's' : ''} ` +
        `(${result.total_pcs} pcs) removed from stock.`,
    });
  } catch (err) {
    if (err instanceof DeleteValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return apiErrorResponse('inward/delete/POST', err, 'Failed to delete inward');
  }
}
