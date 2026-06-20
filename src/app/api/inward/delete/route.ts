import { NextRequest, NextResponse } from 'next/server';
import { DeleteValidationError, deleteInwardImportGroup } from '@/lib/delete-entries';
import { apiErrorResponse } from '@/lib/api-error';
import { InwardImportGroup } from '@/lib/inward';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const invoiceNo = typeof body.invoice_no === 'string' ? body.invoice_no.trim() : '';
    const vendorId = typeof body.vendor_id === 'string' ? body.vendor_id.trim() : '';
    const make = typeof body.make === 'string' ? body.make.trim() : '';
    const inwardLocation = typeof body.inward_location === 'string' ? body.inward_location.trim() : '';
    const createdAt = typeof body.created_at === 'string' ? body.created_at.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason : '';

    const group: InwardImportGroup = {
      invoice_no: invoiceNo,
      vendor_id: vendorId,
      make,
      inward_location: inwardLocation,
      created_at: createdAt,
    };

    if (!invoiceNo || !vendorId || !make || !inwardLocation || !createdAt) {
      return NextResponse.json(
        { error: 'invoice_no, vendor_id, make, inward_location, and created_at are required' },
        { status: 400 }
      );
    }

    const result = await deleteInwardImportGroup(group, reason);

    return NextResponse.json({
      success: true,
      deleted: result,
      message:
        `Inward import deleted — invoice ${result.invoice_no}, ` +
        `${result.make.toUpperCase()}, ${result.inward_location}: ` +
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
