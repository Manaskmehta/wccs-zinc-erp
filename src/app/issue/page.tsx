'use client';

import { useMemo } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { ArrowUpRight, FileOutput } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/loading-skeleton';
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
  const { data: issuesData, isLoading } = useSWR('/api/issues', fetcher);
  const { data: plantData } = useSWR('/api/plants', fetcher);

  const plants: Plant[] = plantData?.plants ?? [];
  const plantMap = Object.fromEntries(plants.map((p) => [p.plant_id, p.plant_name]));

  const groups = useMemo(() => {
    const issues: Issue[] = issuesData?.issues ?? [];
    return groupIssues(issues).sort((a, b) => compareDateStrings(a.issue_date, b.issue_date));
  }, [issuesData?.issues]);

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
        description={`${groups.length} issue${groups.length !== 1 ? 's' : ''} recorded`}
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
                  <th>Shift</th>
                  <th>Time</th>
                  <th>Date</th>
                  <th>Plant</th>
                  <th className="text-right">Pcs</th>
                  <th className="text-right">Gross (kg)</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={`${g.shift}-${g.time}-${g.issue_date}-${g.plant_id}`}>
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
