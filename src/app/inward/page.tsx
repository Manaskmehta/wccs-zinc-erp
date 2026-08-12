'use client';

import { Fragment, useMemo, useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { ChevronDown, ChevronRight, Package, PackagePlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { buttonVariants, Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { SearchInput, matchesQuery } from '@/components/ui/search-input';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { TableSkeleton } from '@/components/loading-skeleton';
import { DeleteEntryDialog } from '@/components/delete-entry-dialog';
import { formatDate, formatInwardLocation, formatMake, sumGrossKg } from '@/lib/format';
import { inwardImportGroupKey } from '@/lib/inward';
import { InwardStock, Vendor } from '@/types';
import { cn } from '@/lib/utils';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

interface InvoiceGroup {
  groupKey: string;
  invoice_no: string;
  vendor_id: string;
  invoice_date: string;
  make: string;
  inward_location: string;
  created_at: string;
  rows: InwardStock[];
  totalIngots: number;
  totalGross: string;
  inStock: number;
  issued: number;
}

function groupByImport(rows: InwardStock[]): InvoiceGroup[] {
  const map = new Map<string, InwardStock[]>();
  for (const row of rows) {
    const key = inwardImportGroupKey(row);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(row);
  }
  return Array.from(map.entries()).map(([groupKey, groupRows]) => {
    const first = groupRows[0];
    return {
      groupKey,
      invoice_no: first.invoice_no,
      vendor_id: first.vendor_id,
      invoice_date: first.invoice_date,
      make: first.make,
      inward_location: first.inward_location,
      created_at: first.created_at,
      rows: groupRows,
      totalIngots: groupRows.length,
      totalGross: sumGrossKg(groupRows),
      inStock: groupRows.filter((r) => r.status === 'IN_STOCK').length,
      issued: groupRows.filter((r) => r.status === 'ISSUED').length,
    };
  });
}

export default function InwardPage() {
  const { data: inwardData, isLoading, mutate } = useSWR('/api/inward/list', fetcher);
  const { data: vendorData } = useSWR('/api/vendors', fetcher);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<InvoiceGroup | null>(null);
  const [query, setQuery] = useState('');

  const inward: InwardStock[] = inwardData?.inward ?? [];
  const vendors: Vendor[] = vendorData?.vendors ?? [];
  const vendorMap = Object.fromEntries(vendors.map((v) => [v.vendor_id, v.vendor_name]));

  const allGroups = groupByImport(inward).sort((a, b) => b.created_at.localeCompare(a.created_at));

  const groups = useMemo(() => {
    if (!query.trim()) return allGroups;
    return allGroups.filter((g) =>
      matchesQuery(
        query,
        g.invoice_no,
        formatMake(g.make),
        formatInwardLocation(g.inward_location),
        vendorMap[g.vendor_id] ?? g.vendor_id,
        formatDate(g.invoice_date),
        g.totalIngots,
        g.inStock,
        g.issued,
        ...g.rows.flatMap((r) => [r.ingot_batch_no, r.batch_no, r.status, r.net_qty_kg, r.gross_qty_kg])
      )
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allGroups, query, vendorData]);

  function canDeleteInvoice(group: InvoiceGroup): boolean {
    return group.rows.every(
      (row) => row.balance_pcs === row.total_pcs && row.status === 'IN_STOCK'
    );
  }

  async function handleDeleteInward(reason: string) {
    if (!deleteTarget) return;

    const res = await fetch('/api/inward/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        invoice_no: deleteTarget.invoice_no,
        vendor_id: deleteTarget.vendor_id,
        make: deleteTarget.make,
        inward_location: deleteTarget.inward_location,
        created_at: deleteTarget.created_at,
        reason,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error ?? 'Failed to delete inward');
    }

    toast.success(json.message ?? 'Inward deleted');
    setDeleteTarget(null);
    await mutate();
  }

  function toggle(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <div className="space-y-8 min-w-0 overflow-x-hidden">
      <PageHeader
        title="All Inward"
        description="Inward entries grouped by vendor invoice — expand to see individual bundles."
        breadcrumbs={[{ label: 'Inward' }]}
        actions={
          <Link href="/inward/new" className={cn(buttonVariants(), 'inline-flex items-center shadow-soft')}>
            <PackagePlus className="mr-2 size-4" />
            New Inward
          </Link>
        }
      />

      <SectionCard
        title="Inward Register"
        description={`${groups.length} invoice${groups.length !== 1 ? 's' : ''} · ${inward.length} total bundles`}
        action={
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search invoice, make, vendor, bundle…"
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
              icon={Package}
              title="No matching entries"
              description={`No inward entries match "${query}". Try a different search.`}
            />
          ) : (
            <EmptyState
              icon={Package}
              title="No inward entries"
              description="Import your first vendor packing slip to start building inventory."
              actionLabel="New Inward"
              actionHref="/inward/new"
            />
          )
        ) : (
          <div className="data-table-wrap rounded-none border-0">
            <table>
              <thead>
                <tr>
                  <th className="w-8 shrink-0 sm:w-10" />
                  <th className="cell-clip">Invoice No.</th>
                  <th>Make</th>
                  <th className="hidden lg:table-cell">Location</th>
                  <th className="hidden sm:table-cell cell-clip">Vendor</th>
                  <th className="hidden md:table-cell">Date</th>
                  <th className="text-right">Bundles</th>
                  <th className="hidden sm:table-cell text-right">Gross (kg)</th>
                  <th className="text-right">In Stock</th>
                  <th className="hidden sm:table-cell text-right">Issued</th>
                  <th className="w-[4.5rem] text-right sm:w-auto">Actions</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => {
                  const isOpen = expanded.has(g.groupKey);
                  return (
                    <Fragment key={g.groupKey}>
                      <tr className="cursor-pointer" onClick={() => toggle(g.groupKey)}>
                        <td className="text-muted-foreground">
                          {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                        </td>
                        <td className="cell-clip font-mono text-sm font-semibold" title={g.invoice_no}>{g.invoice_no}</td>
                        <td className="font-medium">{formatMake(g.make)}</td>
                        <td className="hidden lg:table-cell font-medium">{formatInwardLocation(g.inward_location)}</td>
                        <td className="hidden sm:table-cell cell-clip">{vendorMap[g.vendor_id] ?? g.vendor_id}</td>
                        <td className="hidden md:table-cell text-muted-foreground">{formatDate(g.invoice_date)}</td>
                        <td className="text-right font-mono">{g.totalIngots}</td>
                        <td className="hidden sm:table-cell text-right font-mono text-sm">{g.totalGross}</td>
                        <td className="text-right">
                          <span className="inline-flex min-w-[2rem] justify-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                            {g.inStock}
                          </span>
                        </td>
                        <td className="hidden sm:table-cell text-right">
                          <span className="inline-flex min-w-[2rem] justify-center rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                            {g.issued}
                          </span>
                        </td>
                        <td className="text-right">
                          {canDeleteInvoice(g) ? (
                            <Button
                              variant="destructive"
                              size="xs"
                              className="px-2"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget(g);
                              }}
                            >
                              <Trash2 className="size-3" />
                              <span className="hidden sm:inline">Delete All</span>
                            </Button>
                          ) : (
                            <span
                              className="text-xs text-muted-foreground"
                              title="Delete all related issues first, or only fully unissued invoices can be removed"
                            >
                              —
                            </span>
                          )}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={11} className="bg-muted p-0">
                            <div className="nested-table-wrap">
                              <table>
                                <thead>
                                  <tr className="text-xs uppercase tracking-wider text-muted-foreground">
                                    <th className="pb-2 text-left font-semibold">Bundle No.</th>
                                    <th className="pb-2 text-left font-semibold">Batch No.</th>
                                    <th className="pb-2 text-left font-semibold">Make</th>
                                    <th className="hidden sm:table-cell pb-2 text-left font-semibold">Location</th>
                                    <th className="pb-2 text-right font-semibold">Net (kg)</th>
                                    <th className="pb-2 text-right font-semibold">Gross (kg)</th>
                                    <th className="pb-2 text-right font-semibold">Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {g.rows.map((r) => (
                                    <tr key={r.inward_id} className="border-t border-border/30">
                                      <td className="cell-clip py-2.5 font-medium">{r.ingot_batch_no}</td>
                                      <td className="cell-clip py-2.5 font-mono text-xs text-muted-foreground">{r.batch_no}</td>
                                      <td className="py-2.5 font-medium">{formatMake(r.make)}</td>
                                      <td className="hidden sm:table-cell py-2.5 font-medium">{formatInwardLocation(r.inward_location)}</td>
                                      <td className="py-2.5 text-right font-mono text-xs">{r.net_qty_kg}</td>
                                      <td className="py-2.5 text-right font-mono text-xs">{r.gross_qty_kg}</td>
                                      <td className="py-2.5 text-right">
                                        <StatusBadge status={r.status} />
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
        title="Delete entire inward?"
        description={
          deleteTarget
            ? `All ${deleteTarget.totalIngots} bundle${deleteTarget.totalIngots !== 1 ? 's' : ''} for invoice ` +
              `${deleteTarget.invoice_no} (${formatMake(deleteTarget.make)}, ` +
              `${formatInwardLocation(deleteTarget.inward_location)}, ${deleteTarget.totalGross} kg) ` +
              `will be removed from stock. Rows are archived in the deleted_entries sheet. ` +
              `Only fully unissued imports can be deleted.`
            : ''
        }
        confirmLabel="Delete all"
        onConfirm={async (reason) => {
          try {
            await handleDeleteInward(reason);
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to delete inward');
            throw err;
          }
        }}
      />
    </div>
  );
}
