'use client';

import { Fragment, useMemo, useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { toast } from 'sonner';
import { ChevronDown, ChevronRight, Download, Warehouse } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { SectionCard } from '@/components/ui/section-card';
import { SearchInput, matchesQuery } from '@/components/ui/search-input';
import { EmptyState } from '@/components/ui/empty-state';
import { StatCardSkeleton, TableSkeleton } from '@/components/loading-skeleton';
import { Button, buttonVariants } from '@/components/ui/button';
import { calcPartialWeightKg, sumGrossKg, formatWeightKg } from '@/lib/format';
import { InwardStock } from '@/types';
import { cn } from '@/lib/utils';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

interface BatchGroup {
  batch_no: string;
  rows: InwardStock[];
  count: number;
  totalGross: string;
  make: string;
}

function groupMake(rows: InwardStock[]): string {
  const makes = Array.from(new Set(rows.map((r) => r.make).filter(Boolean)));
  if (makes.length === 0) return '—';
  return makes.map((m) => m.toUpperCase()).join(', ');
}

function groupByBatch(stock: InwardStock[]): BatchGroup[] {
  const map = new Map<string, InwardStock[]>();
  for (const row of stock) {
    if (!map.has(row.batch_no)) map.set(row.batch_no, []);
    map.get(row.batch_no)!.push(row);
  }
  return Array.from(map.entries()).map(([batch_no, rows]) => ({
    batch_no,
    rows,
    count: rows.length,
    totalGross: sumGrossKg(rows),
    make: groupMake(rows),
  }));
}

export default function StockPage() {
  const { data, isLoading } = useSWR('/api/issue/stock', fetcher);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');

  const stock: InwardStock[] = data?.stock ?? [];
  const allGroups = useMemo(() => groupByBatch(data?.stock ?? []), [data?.stock]);

  const groups = useMemo(() => {
    if (!query.trim()) return allGroups;
    return allGroups.filter((g) =>
      matchesQuery(
        query,
        g.batch_no,
        g.make,
        g.count,
        g.rows.reduce((sum, r) => sum + r.balance_pcs, 0),
        ...g.rows.flatMap((r) => [
          r.invoice_no,
          r.ingot_batch_no,
          r.make,
          r.inward_location,
          r.balance_pcs,
          r.total_pcs,
        ])
      )
    );
  }, [allGroups, query]);
  const totalBalancePcs = stock.reduce((sum, r) => sum + r.balance_pcs, 0);
  const totalGross = formatWeightKg(
    stock.reduce(
      (sum, r) => sum + parseFloat(calcPartialWeightKg(r.gross_qty_kg, r.balance_pcs, r.total_pcs)),
      0
    )
  );

  function toggle(batchNo: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(batchNo)) next.delete(batchNo);
      else next.add(batchNo);
      return next;
    });
  }

  function handleDownloadExcel() {
    if (stock.length === 0) {
      toast.error('No live stock to export');
      return;
    }

    const exportRows = stock.map((r) => ({
      'Batch No.': r.batch_no,
      'Invoice No.': r.invoice_no,
      'Bundle No.': r.ingot_batch_no,
      Make: r.make ? r.make.toUpperCase() : '',
      Location: r.inward_location ?? '',
      'Balance Pcs': r.balance_pcs,
      'Total Pcs': r.total_pcs,
      Partial: r.balance_pcs < r.total_pcs ? 'Yes' : 'No',
      'Balance Gross (kg)': Number(
        calcPartialWeightKg(r.gross_qty_kg, r.balance_pcs, r.total_pcs)
      ),
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Live Stock');

    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `live-stock-${stamp}.xlsx`);
    toast.success(`Exported ${exportRows.length} bundle${exportRows.length !== 1 ? 's' : ''} to Excel`);
  }

  return (
    <div className="space-y-8 min-w-0 overflow-x-hidden">
      <PageHeader
        title="Live Stock"
        description="Real-time view of available bundle balance (partial stock included), grouped by batch."
        breadcrumbs={[{ label: 'Stock' }]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={handleDownloadExcel}
              disabled={isLoading || stock.length === 0}
              className="inline-flex items-center"
            >
              <Download className="mr-2 size-4" />
              Download Excel
            </Button>
            <Link href="/issue/new" className={cn(buttonVariants({ variant: 'outline' }), 'inline-flex items-center')}>
              Issue from Stock
            </Link>
          </div>
        }
      />

      {isLoading ? (
        <StatCardSkeleton />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <StatCard label="Balance Pcs" value={totalBalancePcs} subtext="Across all bundles" icon={Warehouse} variant="success" />
          <StatCard label="Balance Gross" value={`${totalGross}`} subtext="Kilograms (kg)" icon={Warehouse} variant="primary" />
        </div>
      )}

      <SectionCard
        title="Stock by Batch"
        description={`${groups.length} batch${groups.length !== 1 ? 'es' : ''} in inventory`}
        action={
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search batch, make, invoice, bundle…"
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
              icon={Warehouse}
              title="No matching stock"
              description={`No stock matches "${query}". Try a different search.`}
            />
          ) : (
            <EmptyState
              icon={Warehouse}
              title="No stock available"
              description="All bundles have been issued or no inward entries exist yet."
              actionLabel="Add Inward Stock"
              actionHref="/inward/new"
            />
          )
        ) : (
          <div className="data-table-wrap rounded-none border-0">
            <table>
              <thead>
                <tr>
                  <th className="w-10" />
                  <th>Batch No.</th>
                  <th>Make</th>
                  <th className="text-right">Bundles</th>
                  <th className="text-right">Balance Pcs</th>
                  <th className="text-right">Balance Gross (kg)</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => {
                  const isOpen = expanded.has(g.batch_no);
                  return (
                    <Fragment key={g.batch_no}>
                      <tr className="cursor-pointer" onClick={() => toggle(g.batch_no)}>
                        <td className="text-muted-foreground">
                          {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                        </td>
                        <td className="cell-clip font-mono text-sm font-semibold">{g.batch_no}</td>
                        <td className="text-xs font-medium uppercase text-muted-foreground">{g.make}</td>
                        <td className="text-right">
                          <span className="inline-flex min-w-[2rem] justify-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                            {g.count}
                          </span>
                        </td>
                        <td className="text-right font-mono text-sm">
                          {g.rows.reduce((sum, r) => sum + r.balance_pcs, 0)}
                        </td>
                        <td className="text-right font-mono text-sm font-semibold">
                          {g.rows
                            .reduce(
                              (sum, r) =>
                                sum + parseFloat(calcPartialWeightKg(r.gross_qty_kg, r.balance_pcs, r.total_pcs)),
                              0
                            )
                            .toFixed(4)}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={6} className="bg-muted p-0">
                            <div className="nested-table-wrap">
                              <table>
                                <thead>
                                  <tr className="text-xs uppercase tracking-wider text-muted-foreground">
                                    <th className="pb-2 text-left font-semibold">Invoice</th>
                                    <th className="pb-2 text-left font-semibold">Bundle No.</th>
                                    <th className="pb-2 text-left font-semibold">Make</th>
                                    <th className="pb-2 text-right font-semibold">Balance Pcs</th>
                                    <th className="pb-2 text-right font-semibold">Balance Gross (kg)</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {g.rows.map((r) => (
                                    <tr key={r.inward_id} className="border-t border-border/30">
                                      <td className="cell-clip py-2.5 font-mono text-xs text-muted-foreground">{r.invoice_no}</td>
                                      <td className="cell-clip py-2.5 font-medium">
                                        {r.ingot_batch_no}
                                        {r.balance_pcs < r.total_pcs && (
                                          <span className="ml-1.5 text-[10px] font-semibold text-amber-600">partial</span>
                                        )}
                                      </td>
                                      <td className="py-2.5 text-xs font-medium uppercase text-muted-foreground">{r.make || '—'}</td>
                                      <td className="py-2.5 text-right font-mono text-xs">
                                        {r.balance_pcs} / {r.total_pcs}
                                      </td>
                                      <td className="py-2.5 text-right font-mono text-xs font-semibold">
                                        {calcPartialWeightKg(r.gross_qty_kg, r.balance_pcs, r.total_pcs)}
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
    </div>
  );
}
