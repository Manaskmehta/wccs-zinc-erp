'use client';

import { Fragment, useMemo, useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, ChevronRight, FileOutput, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { buttonVariants, Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { SearchInput, matchesQuery } from '@/components/ui/search-input';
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
  const [query, setQuery] = useState('');

  const plants: Plant[] = plantData?.plants ?? [];
  const plantMap = Object.fromEntries(plants.map((p) => [p.plant_id, p.plant_name]));

  const allGroups = useMemo(() => {
    const issues: Issue[] = issuesData?.issues ?? [];
    return groupIssues(issues).sort((a, b) => compareDateStrings(a.issue_date, b.issue_date));
  }, [issuesData?.issues]);

  const groups = useMemo(() => {
    if (!query.trim()) return allGroups;
    return allGroups.filter((g) =>
      matchesQuery(
        query,
        g.shift,
        formatIssueTime(g.time),
        formatDate(g.issue_date),
        plantMap[g.plant_id] ?? g.plant_id,
        g.totalPcs,
        g.totalGross,
        ...g.rows.flatMap((r) => [r.ingot_batch_no, r.issued_pcs, r.gross_qty_kg])
      )
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allGroups, query, plantData]);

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
    <div className="space-y-8 min-w-0 overflow-x-hidden">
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
        action={
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search shift, date, plant, bundle…"
          />
        }
        noPadding
      >
        {isLoading ? (
          <div className="p-6">
            <TableSkeleton rows={8} />
          </div>
        ) : groups.length === 0 ? (
          query.trim() ? (
            <EmptyState
              icon={FileOutput}
              title="No matching issues"
              description={`No issues match "${query}". Try a different search.`}
            />
          ) : (
            <EmptyState
              icon={FileOutput}
              title="No issues recorded"
              description="Issue bundles from stock to a plant to start building your outbound register."
              actionLabel="Create Issue"
              actionHref="/issue/new"
            />
          )
        ) : (
          <div className="data-table-wrap rounded-none border-0">
            <table>
              <thead>
                <tr>
                  <th className="w-8 shrink-0 sm:w-10" />
                  <th>Shift</th>
                  <th className="hidden sm:table-cell">Time</th>
                  <th className="hidden md:table-cell">Date</th>
                  <th className="cell-clip">Plant</th>
                  <th className="text-right">Pcs</th>
                  <th className="hidden sm:table-cell text-right">Gross (kg)</th>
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
                        <td className="hidden sm:table-cell text-muted-foreground">{formatIssueTime(g.time)}</td>
                        <td className="hidden md:table-cell text-muted-foreground">{formatDate(g.issue_date)}</td>
                        <td className="cell-clip font-medium">{plantMap[g.plant_id] ?? g.plant_id}</td>
                        <td className="text-right">
                          <span className="inline-flex min-w-[2rem] justify-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-bold">
                            {g.totalPcs}
                          </span>
                        </td>
                        <td className="hidden sm:table-cell text-right font-mono text-sm font-semibold">{g.totalGross}</td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={7} className="bg-muted p-0">
                            <div className="nested-table-wrap">
                              <table>
                                <thead>
                                  <tr className="text-xs uppercase tracking-wider text-muted-foreground">
                                    <th className="pb-2 text-left font-semibold">Bundle No.</th>
                                    <th className="pb-2 text-right font-semibold">Issued Pcs</th>
                                    <th className="pb-2 text-right font-semibold">Gross (kg)</th>
                                    <th className="pb-2 w-[4.5rem] text-right font-semibold sm:w-auto">Actions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {g.rows.map((row) => (
                                    <tr key={row.issue_id} className="border-t border-border/30">
                                      <td className="cell-clip py-2.5 font-medium">{row.ingot_batch_no}</td>
                                      <td className="py-2.5 text-right font-mono text-xs">{row.issued_pcs}</td>
                                      <td className="py-2.5 text-right font-mono text-xs">{row.gross_qty_kg}</td>
                                      <td className="py-2.5 text-right">
                                        <Button
                                          variant="destructive"
                                          size="xs"
                                          className="px-2"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setDeleteTarget(row);
                                          }}
                                        >
                                          <Trash2 className="size-3" />
                                          <span className="hidden sm:inline">Delete</span>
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
