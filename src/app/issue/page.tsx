'use client';

import { Fragment, useMemo, useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, ChevronRight, FileOutput, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { buttonVariants, Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/loading-skeleton';
import { DeleteEntryDialog } from '@/components/delete-entry-dialog';
import { formatDate, formatIssueTime, sumGrossKg, sumIssuedPcs, compareDateStrings } from '@/lib/format';
import { Plant, Issue } from '@/types';
import { cn } from '@/lib/utils';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

interface IssueGroup {
  shift: string;
  time: string;
  issue_date: string;
  plant_id: string;
  rows: Issue[];
  totalPcs: number;
  totalGross: string;
}

function groupIssues(issues: Issue[]): IssueGroup[] {
  const map = new Map<string, Issue[]>();
  for (const row of issues) {
    const key = `${row.shift}::${row.time}::${row.issue_date}::${row.plant_id}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(row);
  }
  return Array.from(map.values()).map((groupRows) => {
    const first = groupRows[0];
    return {
      shift: first.shift,
      time: first.time,
      issue_date: first.issue_date,
      plant_id: first.plant_id,
      rows: groupRows,
      totalPcs: sumIssuedPcs(groupRows),
      totalGross: sumGrossKg(groupRows),
    };
  });
}

export default function IssuePage() {
  const { data: issuesData, isLoading, mutate } = useSWR('/api/issues', fetcher);
  const { data: plantData } = useSWR('/api/plants', fetcher);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<Issue | null>(null);

  const plants: Plant[] = plantData?.plants ?? [];
  const plantMap = Object.fromEntries(plants.map((p) => [p.plant_id, p.plant_name]));

  const groups = useMemo(() => {
    const issues: Issue[] = issuesData?.issues ?? [];
    return groupIssues(issues).sort((a, b) => compareDateStrings(a.issue_date, b.issue_date));
  }, [issuesData?.issues]);

  function toggle(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function handleDeleteIssue(reason: string) {
    if (!deleteTarget) return;

    const res = await fetch('/api/issue/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issue_id: deleteTarget.issue_id, reason }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error ?? 'Failed to delete issue');
    }

    toast.success(json.message ?? 'Issue deleted and stock restored');
    setDeleteTarget(null);
    await mutate();
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="All Issues"
        description="History of bundles issued to plants, grouped by shift and time."
        breadcrumbs={[{ label: 'Issue' }]}
        actions={
          <Link href="/issue/new" className={cn(buttonVariants(), 'inline-flex items-center shadow-soft')}>
            <ArrowUpRight className="mr-2 size-4" />
            New Issue
          </Link>
        }
      />

      <SectionCard
        title="Issue Register"
        description={`${groups.length} issue${groups.length !== 1 ? 's' : ''} recorded · expand a row to delete individual entries`}
        noPadding
      >
        {isLoading ? (
          <div className="p-6">
            <TableSkeleton rows={8} />
          </div>
        ) : groups.length === 0 ? (
          <EmptyState
            icon={FileOutput}
            title="No issues recorded"
            description="Issue bundles from stock to a plant to start building your outbound register."
            actionLabel="Create Issue"
            actionHref="/issue/new"
          />
        ) : (
          <div className="data-table-wrap rounded-none border-0">
            <table>
              <thead>
                <tr>
                  <th className="w-10" />
                  <th>Shift</th>
                  <th>Time</th>
                  <th>Date</th>
                  <th>Plant</th>
                  <th className="text-right">Pcs</th>
                  <th className="text-right">Gross (kg)</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => {
                  const key = `${g.shift}-${g.time}-${g.issue_date}-${g.plant_id}`;
                  const isOpen = expanded.has(key);
                  return (
                    <Fragment key={key}>
                      <tr className="cursor-pointer" onClick={() => toggle(key)}>
                        <td className="text-muted-foreground">
                          {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                        </td>
                        <td className="font-medium">{g.shift}</td>
                        <td className="text-muted-foreground">{formatIssueTime(g.time)}</td>
                        <td className="text-muted-foreground">{formatDate(g.issue_date)}</td>
                        <td className="font-medium">{plantMap[g.plant_id] ?? g.plant_id}</td>
                        <td className="text-right">
                          <span className="inline-flex min-w-[2rem] justify-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-bold">
                            {g.totalPcs}
                          </span>
                        </td>
                        <td className="text-right font-mono text-sm font-semibold">{g.totalGross}</td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={7} className="bg-muted p-0">
                            <div className="overflow-x-auto border-t border-border/40 px-2 py-3 sm:px-4">
                              <table className="w-full min-w-[520px] text-sm">
                                <thead>
                                  <tr className="text-xs uppercase tracking-wider text-muted-foreground">
                                    <th className="pb-2 text-left font-semibold">Bundle No.</th>
                                    <th className="pb-2 text-right font-semibold">Issued Pcs</th>
                                    <th className="pb-2 text-right font-semibold">Gross (kg)</th>
                                    <th className="pb-2 text-right font-semibold">Actions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {g.rows.map((row) => (
                                    <tr key={row.issue_id} className="border-t border-border/30">
                                      <td className="py-2.5 font-medium">{row.ingot_batch_no}</td>
                                      <td className="py-2.5 text-right font-mono text-xs">{row.issued_pcs}</td>
                                      <td className="py-2.5 text-right font-mono text-xs">{row.gross_qty_kg}</td>
                                      <td className="py-2.5 text-right">
                                        <Button
                                          variant="destructive"
                                          size="xs"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setDeleteTarget(row);
                                          }}
                                        >
                                          <Trash2 className="size-3" />
                                          Delete
                                        </Button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <DeleteEntryDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete issue entry?"
        description={
          deleteTarget
            ? `Bundle ${deleteTarget.ingot_batch_no} — ${deleteTarget.issued_pcs} pcs will be restored to stock. ` +
              `The issue row is archived in the deleted_entries sheet before removal.`
            : ''
        }
        confirmLabel="Delete & restore stock"
        onConfirm={async (reason) => {
          try {
            await handleDeleteIssue(reason);
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to delete issue');
            throw err;
          }
        }}
      />
    </div>
  );
}
