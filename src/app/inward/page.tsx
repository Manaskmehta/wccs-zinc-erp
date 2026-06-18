'use client';

import { Fragment, useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { ChevronDown, ChevronRight, Package, PackagePlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { buttonVariants, Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusBadge } from '@/components/ui/status-badge';
import { TableSkeleton } from '@/components/loading-skeleton';
import { DeleteEntryDialog } from '@/components/delete-entry-dialog';
import { formatDate, formatInwardLocation, formatMake, sumGrossKg, compareDateStrings } from '@/lib/format';
import { InwardStock, Vendor } from '@/types';
import { cn } from '@/lib/utils';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

interface InvoiceGroup {
  invoice_no: string;
  vendor_id: string;
  invoice_date: string;
  make: string;
  inward_location: string;
  rows: InwardStock[];
  totalIngots: number;
  totalGross: string;
  inStock: number;
  issued: number;
}

function groupByInvoice(rows: InwardStock[]): InvoiceGroup[] {
  const map = new Map<string, InwardStock[]>();
  for (const row of rows) {
    const key = `${row.invoice_no}::${row.vendor_id}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(row);
  }
  return Array.from(map.values()).map((groupRows) => {
    const first = groupRows[0];
    return {
      invoice_no: first.invoice_no,
      vendor_id: first.vendor_id,
      invoice_date: first.invoice_date,
      make: first.make,
      inward_location: first.inward_location,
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
  const [deleteTarget, setDeleteTarget] = useState<InwardStock | null>(null);

  const inward: InwardStock[] = inwardData?.inward ?? [];
  const vendors: Vendor[] = vendorData?.vendors ?? [];
  const vendorMap = Object.fromEntries(vendors.map((v) => [v.vendor_id, v.vendor_name]));

  const groups = groupByInvoice(inward).sort(
    (a, b) => compareDateStrings(a.invoice_date, b.invoice_date)
  );

  function canDeleteBundle(row: InwardStock): boolean {
    return row.balance_pcs === row.total_pcs && row.status === 'IN_STOCK';
  }

  async function handleDeleteInward(reason: string) {
    if (!deleteTarget) return;

    const res = await fetch('/api/inward/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inward_id: deleteTarget.inward_id, reason }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error ?? 'Failed to delete inward bundle');
    }

    toast.success(json.message ?? 'Inward bundle deleted');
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
    <div className="space-y-8">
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
        noPadding
      >
        {isLoading ? (
          <div className="p-6">
            <TableSkeleton rows={8} />
          </div>
        ) : groups.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No inward entries"
            description="Import your first vendor packing slip to start building inventory."
            actionLabel="New Inward"
            actionHref="/inward/new"
          />
        ) : (
          <div className="data-table-wrap rounded-none border-0">
            <table>
              <thead>
                <tr>
                  <th className="w-10" />
                  <th>Invoice No.</th>
                  <th>Make</th>
                  <th>Location</th>
                  <th>Vendor</th>
                  <th>Date</th>
                  <th className="text-right">Bundles</th>
                  <th className="text-right">Gross (kg)</th>
                  <th className="text-right">In Stock</th>
                  <th className="text-right">Issued</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => {
                  const key = `${g.invoice_no}::${g.vendor_id}`;
                  const isOpen = expanded.has(key);
                  return (
                    <Fragment key={key}>
                      <tr className="cursor-pointer" onClick={() => toggle(key)}>
                        <td className="text-muted-foreground">
                          {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                        </td>
                        <td className="font-mono text-sm font-semibold">{g.invoice_no}</td>
                        <td className="font-medium">{formatMake(g.make)}</td>
                        <td className="font-medium">{formatInwardLocation(g.inward_location)}</td>
                        <td>{vendorMap[g.vendor_id] ?? g.vendor_id}</td>
                        <td className="text-muted-foreground">{formatDate(g.invoice_date)}</td>
                        <td className="text-right font-mono">{g.totalIngots}</td>
                        <td className="text-right font-mono text-sm">{g.totalGross}</td>
                        <td className="text-right">
                          <span className="inline-flex min-w-[2rem] justify-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                            {g.inStock}
                          </span>
                        </td>
                        <td className="text-right">
                          <span className="inline-flex min-w-[2rem] justify-center rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                            {g.issued}
                          </span>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={10} className="bg-muted p-0">
                            <div className="overflow-x-auto border-t border-border/40 px-2 py-3 sm:px-4">
                              <table className="w-full min-w-[480px] text-sm">
                                <thead>
                                  <tr className="text-xs uppercase tracking-wider text-muted-foreground">
                                    <th className="pb-2 text-left font-semibold">Bundle No.</th>
                                    <th className="pb-2 text-left font-semibold">Batch No.</th>
                                    <th className="pb-2 text-right font-semibold">Net (kg)</th>
                                    <th className="pb-2 text-right font-semibold">Gross (kg)</th>
                                    <th className="pb-2 text-right font-semibold">Status</th>
                                    <th className="pb-2 text-right font-semibold">Actions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {g.rows.map((r) => (
                                    <tr key={r.inward_id} className="border-t border-border/30">
                                      <td className="py-2.5 font-medium">{r.ingot_batch_no}</td>
                                      <td className="py-2.5 font-mono text-xs text-muted-foreground">{r.batch_no}</td>
                                      <td className="py-2.5 text-right font-mono text-xs">{r.net_qty_kg}</td>
                                      <td className="py-2.5 text-right font-mono text-xs">{r.gross_qty_kg}</td>
                                      <td className="py-2.5 text-right">
                                        <StatusBadge status={r.status} />
                                      </td>
                                      <td className="py-2.5 text-right">
                                        {canDeleteBundle(r) ? (
                                          <Button
                                            variant="destructive"
                                            size="xs"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setDeleteTarget(r);
                                            }}
                                          >
                                            <Trash2 className="size-3" />
                                            Delete
                                          </Button>
                                        ) : (
                                          <span
                                            className="text-xs text-muted-foreground"
                                            title="Delete all related issues first, or only unissued bundles can be removed"
                                          >
                                            —
                                          </span>
                                        )}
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
        title="Delete inward bundle?"
        description={
          deleteTarget
            ? `Bundle ${deleteTarget.ingot_batch_no} (invoice ${deleteTarget.invoice_no}) will be removed from stock. ` +
              `The full row is archived in the deleted_entries sheet. This only works for bundles with no issues.`
            : ''
        }
        confirmLabel="Delete bundle"
        onConfirm={async (reason) => {
          try {
            await handleDeleteInward(reason);
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to delete inward bundle');
            throw err;
          }
        }}
      />
    </div>
  );
}
