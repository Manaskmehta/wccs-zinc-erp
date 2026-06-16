import { NextRequest, NextResponse } from 'next/server';
import { readSheet, appendRows, updateInwardAfterIssue } from '@/lib/sheets';
import { apiErrorResponse } from '@/lib/api-error';
import { calcPartialWeightKg } from '@/lib/format';
import { rowToInward } from '@/lib/inward';
import { IssueShift, IssueTime } from '@/types';
import { v4 as uuidv4 } from 'uuid';

const VALID_SHIFTS: IssueShift[] = ['Day', 'Night'];
const VALID_TIMES: IssueTime[] = ['opening', 'shift-break', 'closing'];

interface IssuePayload {
  shift: IssueShift;
  time: IssueTime;
  issue_date: string;
  plant_id: string;
  selected_rows: Array<{
    inward_id: string;
    ingot_batch_no: string;
    issued_pcs: number;
  }>;
}

export async function POST(req: NextRequest) {
  try {
    const body: IssuePayload = await req.json();
    const { shift, time, issue_date, plant_id, selected_rows } = body;

    if (!shift || !time || !plant_id || !selected_rows?.length) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (!VALID_SHIFTS.includes(shift) || !VALID_TIMES.includes(time)) {
      return NextResponse.json({ error: 'Invalid shift or time' }, { status: 400 });
    }

    const inwardRows = await readSheet('inward_stock');
    const inwardMap = new Map(
      inwardRows.filter((r) => r[0]).map((row) => [row[0], rowToInward(row)])
    );

    const now = new Date().toISOString();
    const issueRows: unknown[][] = [];
    let totalPcs = 0;
    let totalGrossWeight = 0;

    for (const row of selected_rows) {
      const inward = inwardMap.get(row.inward_id);
      if (!inward) {
        return NextResponse.json({ error: `Inward ${row.inward_id} not found` }, { status: 400 });
      }

      const issuedPcs = Number(row.issued_pcs);
      if (!Number.isInteger(issuedPcs) || issuedPcs < 1 || issuedPcs > inward.balance_pcs) {
        return NextResponse.json(
          {
            error: `Invalid issue quantity for ${inward.ingot_batch_no}. Available: ${inward.balance_pcs} pcs`,
          },
          { status: 400 }
        );
      }

      const grossIssued = calcPartialWeightKg(inward.gross_qty_kg, issuedPcs, inward.total_pcs);
      totalPcs += issuedPcs;
      totalGrossWeight += parseFloat(grossIssued);

      issueRows.push([
        uuidv4(),
        shift,
        time,
        issue_date,
        plant_id,
        row.inward_id,
        row.ingot_batch_no,
        issuedPcs,
        grossIssued,
        now,
      ]);
    }

    await appendRows('issues', issueRows);

    for (const row of selected_rows) {
      try {
        await updateInwardAfterIssue(row.inward_id, Number(row.issued_pcs));
      } catch (err) {
        console.error(`Failed to update inward ${row.inward_id} after issue:`, err);
      }
    }

    return NextResponse.json({
      success: true,
      issued: selected_rows.length,
      issued_pcs: totalPcs,
      total_gross_weight_kg: totalGrossWeight.toFixed(2),
    });
  } catch (err) {
    return apiErrorResponse('issue/confirm/POST', err, 'Failed to confirm issue');
  }
}
