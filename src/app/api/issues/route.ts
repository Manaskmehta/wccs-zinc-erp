import { NextResponse } from 'next/server';
import { readSheet } from '@/lib/sheets';
import { apiErrorResponse } from '@/lib/api-error';
import { rowToCanonicalIssue } from '@/lib/sheet-schema';
import { Issue, IssueShift, IssueTime } from '@/types';
import { dynamic, NO_CACHE_HEADERS, revalidate } from '@/lib/api-route';

export { dynamic, revalidate };

export async function GET() {
  try {
    const rows = await readSheet('issues');
    const issues: Issue[] = rows.filter((r) => r[0]).map((row) => {
      const canonical = rowToCanonicalIssue(row);
      return {
        issue_id: canonical.issue_id,
        shift: canonical.shift as IssueShift | string,
        time: canonical.time as IssueTime | string,
        issue_date: canonical.issue_date,
        plant_id: canonical.plant_id,
        inward_id: canonical.inward_id,
        ingot_batch_no: canonical.ingot_batch_no,
        issued_pcs: canonical.issued_pcs,
        gross_qty_kg: canonical.gross_qty_kg,
        created_at: canonical.created_at,
      };
    });
    return NextResponse.json({ issues }, { headers: NO_CACHE_HEADERS });
  } catch (err) {
    return apiErrorResponse('issues/GET', err, 'Failed to fetch issues');
  }
}
