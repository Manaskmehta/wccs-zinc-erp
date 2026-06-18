import { NextRequest, NextResponse } from 'next/server';
import { DeleteValidationError, deleteIssueEntry } from '@/lib/delete-entries';
import { apiErrorResponse } from '@/lib/api-error';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const issueId = typeof body.issue_id === 'string' ? body.issue_id.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason : '';

    if (!issueId) {
      return NextResponse.json({ error: 'issue_id is required' }, { status: 400 });
    }

    const result = await deleteIssueEntry(issueId, reason);

    return NextResponse.json({
      success: true,
      deleted: result,
      message:
        `Issue reversed: ${result.issued_pcs} pcs restored to bundle ${result.ingot_batch_no} ` +
        `(balance ${result.balance_before} → ${result.balance_after}).`,
    });
  } catch (err) {
    if (err instanceof DeleteValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return apiErrorResponse('issue/delete/POST', err, 'Failed to delete issue');
  }
}
