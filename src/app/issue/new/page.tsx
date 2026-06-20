'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { toast } from 'sonner';
import { Loader2, Scale, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plant, InwardStock, IssueShift, IssueTime, InwardMake } from '@/types';
import { calcPartialWeightKg, todayDisplayDate } from '@/lib/format';
import { DatePicker } from '@/components/ui/date-picker';
import { INGOT_BATCH_PCS, INWARD_MAKES } from '@/lib/inward';
import { StickyActionBar } from '@/components/ui/sticky-action-bar';
import { cn } from '@/lib/utils';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

const SHIFTS: IssueShift[] = ['Day', 'Night'];
const TIMES: { value: IssueTime; label: string }[] = [
  { value: 'opening', label: 'Opening' },
  { value: 'shift-break', label: 'Shift Break' },
  { value: 'closing', label: 'Closing' },
];

type IssueSelection = { inward_id: string; issued_pcs: number };

function filterStock(
  rows: InwardStock[],
  ingot: string,
  gross: string,
  make: InwardMake | '',
  batch: string
): InwardStock[] {
  let result = rows;
  const ingotFilter = ingot.trim().toLowerCase();
  const grossFilter = gross.trim();
  const batchFilter = batch.trim().toLowerCase();

  if (ingotFilter) {
    result = result.filter((r) => r.ingot_batch_no.toLowerCase().includes(ingotFilter));
  }
  if (grossFilter) {
    result = result.filter(
      (r) =>
        r.gross_qty_kg.includes(grossFilter) ||
        calcPartialWeightKg(r.gross_qty_kg, r.balance_pcs, r.total_pcs).includes(grossFilter)
    );
  }
  if (make) {
    result = result.filter((r) => r.make === make);
  }
  if (batchFilter) {
    result = result.filter((r) => r.batch_no.toLowerCase().includes(batchFilter));
  }

  return result;
}

export default function NewIssuePage() {
  const router = useRouter();
  const { data: plantData } = useSWR('/api/plants', fetcher);
  const { data: stockData, isLoading: stockLoading } = useSWR('/api/issue/stock', fetcher);

  const [shift, setShift] = useState<IssueShift | ''>('');
  const [time, setTime] = useState<IssueTime | ''>('');
  const [issueDate, setIssueDate] = useState(todayDisplayDate());
  const [plantId, setPlantId] = useState('');

  const [filterIngot, setFilterIngot] = useState('');
  const [filterGross, setFilterGross] = useState('');
  const [filterMake, setFilterMake] = useState<InwardMake | ''>('');
  const [filterBatch, setFilterBatch] = useState('');
  const [selections, setSelections] = useState<Record<string, number>>({});
  const [confirming, setConfirming] = useState(false);

  const plants: Plant[] = plantData?.plants ?? [];
  const allStock: InwardStock[] = stockData?.stock ?? [];

  const plantItems = useMemo(
    () => plants.map((p) => ({ value: p.plant_id, label: p.plant_name })),
    [plants]
  );
  const shiftItems = useMemo(() => SHIFTS.map((s) => ({ value: s, label: s })), []);
  const makeItems = useMemo(
    () => INWARD_MAKES.map((m) => ({ value: m, label: m.toUpperCase() })),
    []
  );

  const allStockMap = useMemo(
    () => Object.fromEntries(allStock.map((r) => [r.inward_id, r])),
    [allStock]
  );

  const filteredStock = useMemo(() => {
    const filtered = filterStock(allStock, filterIngot, filterGross, filterMake, filterBatch);
    return [...filtered].sort((a, b) => a.ingot_batch_no.localeCompare(b.ingot_batch_no));
  }, [allStock, filterIngot, filterGross, filterMake, filterBatch]);

  const selectedEntries: IssueSelection[] = Object.entries(selections).map(([inward_id, issued_pcs]) => ({
    inward_id,
    issued_pcs,
  }));

  const totalIssuedPcs = selectedEntries.reduce((sum, s) => sum + s.issued_pcs, 0);
  const totalGross = selectedEntries
    .reduce((sum, s) => {
      const row = allStockMap[s.inward_id];
      if (!row) return sum;
      return sum + parseFloat(calcPartialWeightKg(row.gross_qty_kg, s.issued_pcs, row.total_pcs));
    }, 0)
    .toFixed(4);

  const selectedPlantName = plants.find((p) => p.plant_id === plantId)?.plant_name;
  const hasActiveFilters = Boolean(filterIngot.trim() || filterGross.trim() || filterMake || filterBatch.trim());
  const hiddenSelectedCount = selectedEntries.filter((s) => !filteredStock.some((r) => r.inward_id === s.inward_id)).length;

  const allVisibleSelected =
    filteredStock.length > 0 && filteredStock.every((r) => selections[r.inward_id] !== undefined);

  const hasValidSelections =
    selectedEntries.length > 0 &&
    selectedEntries.every((s) => {
      const row = allStockMap[s.inward_id];
      return row && s.issued_pcs >= 1 && s.issued_pcs <= row.balance_pcs;
    });

  const canConfirm = shift && time && issueDate && plantId && hasValidSelections && !confirming;

  function toggleRow(row: InwardStock) {
    setSelections((prev) => {
      const next = { ...prev };
      if (next[row.inward_id] !== undefined) {
        delete next[row.inward_id];
      } else {
        next[row.inward_id] = row.balance_pcs;
      }
      return next;
    });
  }

  function updateIssuePcs(inwardId: string, value: string, maxPcs: number) {
    const parsed = parseInt(value, 10);
    setSelections((prev) => ({
      ...prev,
      [inwardId]: Number.isNaN(parsed) ? 0 : Math.min(Math.max(parsed, 0), maxPcs),
    }));
  }

  function toggleSelectAllVisible() {
    setSelections((prev) => {
      if (allVisibleSelected) {
        const next = { ...prev };
        for (const row of filteredStock) delete next[row.inward_id];
        return next;
      }
      const next = { ...prev };
      for (const row of filteredStock) next[row.inward_id] = row.balance_pcs;
      return next;
    });
  }

  function clearFilters() {
    setFilterIngot('');
    setFilterGross('');
    setFilterMake('');
    setFilterBatch('');
  }

  async function handleConfirm() {
    if (!canConfirm) return;
    setConfirming(true);
    try {
      const res = await fetch('/api/issue/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shift,
          time,
          issue_date: issueDate,
          plant_id: plantId,
          selected_rows: selectedEntries.map((s) => {
            const row = allStockMap[s.inward_id];
            return {
              inward_id: s.inward_id,
              ingot_batch_no: row.ingot_batch_no,
              issued_pcs: s.issued_pcs,
            };
          }),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail ?? json.error ?? 'Failed to confirm issue');
      toast.success(
        `${json.issued_pcs} pcs from ${json.issued} bundle(s) issued to ${selectedPlantName ?? 'plant'} — ${json.total_gross_weight_kg} kg`
      );
      router.push('/issue');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to confirm issue');
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="min-w-0 space-y-6 overflow-x-hidden pb-32 sm:space-y-8 sm:pb-28">
      <PageHeader
        title="New Issue"
        description="Issue full or partial quantities from ingot bundles (40 pcs each) to a plant."
        breadcrumbs={[{ label: 'Issue', href: '/issue' }, { label: 'New Issue' }]}
      />

      <SectionCard title="Issue Details" description="Shift, time slot, and plant">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
          <div className="space-y-2">
            <Label>Shift *</Label>
            <Select
              value={shift}
              onValueChange={(v) => setShift((v as IssueShift) ?? '')}
              items={shiftItems}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue placeholder="Select shift" />
              </SelectTrigger>
              <SelectContent>
                {SHIFTS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Time *</Label>
            <Select
              value={time}
              onValueChange={(v) => setTime((v as IssueTime) ?? '')}
              items={TIMES}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue placeholder="Select time" />
              </SelectTrigger>
              <SelectContent>
                {TIMES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="issue_date">Issue Date *</Label>
            <DatePicker
              id="issue_date"
              value={issueDate}
              onChange={setIssueDate}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Plant *</Label>
            <Select
              value={plantId}
              onValueChange={(v) => setPlantId(v ?? '')}
              items={plantItems}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue placeholder="Select plant" />
              </SelectTrigger>
              <SelectContent>
                {plants.map((p) => (
                  <SelectItem key={p.plant_id} value={p.plant_id}>
                    {p.plant_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {plants.length === 0 && (
              <p className="text-xs text-muted-foreground">Add a plant under Masters first.</p>
            )}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Browse Stock"
        description={`All available bundles load once. Filter below without losing your selections. Each bundle = ${INGOT_BATCH_PCS} pcs.`}
        noPadding
      >
        <div className="border-b border-border/60 bg-muted/20 px-4 py-4 sm:px-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 sm:gap-4">
            <div className="space-y-2">
              <Label className="text-xs">Bundle No.</Label>
              <Input
                value={filterIngot}
                onChange={(e) => setFilterIngot(e.target.value)}
                placeholder="Filter by bundle…"
                className="h-9 font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Batch No.</Label>
              <Input
                value={filterBatch}
                onChange={(e) => setFilterBatch(e.target.value)}
                placeholder="Filter by batch…"
                className="h-9 font-mono text-sm"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Make</Label>
              <Select
                value={filterMake}
                onValueChange={(v) => setFilterMake((v as InwardMake) ?? '')}
                items={makeItems}
              >
                <SelectTrigger className="h-9 w-full">
                  <SelectValue placeholder="All makes" />
                </SelectTrigger>
                <SelectContent>
                  {INWARD_MAKES.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m.toUpperCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Gross Weight (kg)</Label>
              <Input
                value={filterGross}
                onChange={(e) => setFilterGross(e.target.value)}
                placeholder="Filter by weight…"
                className="h-9 font-mono text-sm"
              />
            </div>
            <div className="flex items-end">
              <Button
                type="button"
                variant="outline"
                onClick={clearFilters}
                disabled={!hasActiveFilters}
                className="h-9 w-full"
              >
                <X className="mr-2 size-4" />
                Clear filters
              </Button>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-6">
          {stockLoading ? (
            <div className="flex items-center justify-center py-16 text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-5 animate-spin" />
              Loading all available stock…
            </div>
          ) : allStock.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No stock with balance pcs available.
            </p>
          ) : filteredStock.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No bundles match the current filters.
              {selectedEntries.length > 0 && (
                <span className="mt-2 block">
                  {selectedEntries.length} bundle{selectedEntries.length !== 1 ? 's' : ''} still selected — clear filters to view them.
                </span>
              )}
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border/60">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/30 px-4 py-3">
                <p className="text-sm font-medium text-muted-foreground">
                  Showing {filteredStock.length} of {allStock.length} bundle{allStock.length !== 1 ? 's' : ''}
                  {selectedEntries.length > 0 && (
                    <span className="ml-2 text-primary">
                      · {selectedEntries.length} selected
                      {hiddenSelectedCount > 0 ? ` (${hiddenSelectedCount} hidden by filter)` : ''}
                    </span>
                  )}
                </p>
                <Button type="button" variant="outline" size="sm" onClick={toggleSelectAllVisible}>
                  {allVisibleSelected ? 'Deselect visible' : `Select visible (${filteredStock.length})`}
                </Button>
              </div>
              <div className="max-h-[min(70vh,640px)] overflow-y-auto overflow-x-hidden">
                <div className="data-table-wrap rounded-none border-0">
                  <table>
                    <thead className="sticky top-0 z-10 bg-background">
                      <tr>
                        <th className="w-10" />
                        <th className="cell-clip">Bundle No.</th>
                        <th className="hidden sm:table-cell cell-clip">Batch No.</th>
                        <th className="hidden sm:table-cell">Make</th>
                        <th className="text-right">Balance Pcs</th>
                        <th className="text-right">Issue Pcs</th>
                        <th className="hidden sm:table-cell text-right">Balance Gross (kg)</th>
                        <th className="hidden md:table-cell cell-clip">Invoice</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStock.map((row) => {
                        const isSelected = selections[row.inward_id] !== undefined;
                        const issuePcs = selections[row.inward_id] ?? 0;
                        const balanceGross = calcPartialWeightKg(row.gross_qty_kg, row.balance_pcs, row.total_pcs);
                        const isPartial = row.balance_pcs < row.total_pcs;
                        return (
                          <tr
                            key={row.inward_id}
                            className={cn(isSelected && 'bg-primary/5')}
                          >
                            <td>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleRow(row)}
                                className="size-4 cursor-pointer rounded border-border accent-primary"
                                aria-label={`Select bundle ${row.ingot_batch_no}`}
                              />
                            </td>
                            <td
                              className="cell-clip cursor-pointer font-mono text-sm font-medium"
                              onClick={() => toggleRow(row)}
                            >
                              <span className="truncate">{row.ingot_batch_no}</span>
                              {isPartial && (
                                <span className="ml-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200 sm:ml-2 sm:px-2">
                                  Partial
                                </span>
                              )}
                            </td>
                            <td
                              className="hidden sm:table-cell cell-clip cursor-pointer font-mono text-xs text-muted-foreground"
                              onClick={() => toggleRow(row)}
                            >
                              {row.batch_no}
                            </td>
                            <td
                              className="hidden sm:table-cell cursor-pointer text-xs font-medium uppercase text-muted-foreground"
                              onClick={() => toggleRow(row)}
                            >
                              {row.make || '—'}
                            </td>
                            <td
                              className="cursor-pointer text-right font-mono text-sm"
                              onClick={() => toggleRow(row)}
                            >
                              {row.balance_pcs} / {row.total_pcs}
                            </td>
                            <td className="text-right">
                              {isSelected ? (
                                <Input
                                  type="number"
                                  min={1}
                                  max={row.balance_pcs}
                                  value={issuePcs || ''}
                                  onChange={(e) => updateIssuePcs(row.inward_id, e.target.value, row.balance_pcs)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="ml-auto h-8 w-16 max-w-full font-mono text-sm"
                                />
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="hidden sm:table-cell cursor-pointer text-right font-mono text-sm font-semibold" onClick={() => toggleRow(row)}>
                              {balanceGross}
                            </td>
                            <td
                              className="hidden md:table-cell cell-clip cursor-pointer font-mono text-xs text-muted-foreground"
                              onClick={() => toggleRow(row)}
                            >
                              {row.invoice_no}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </SectionCard>

      <StickyActionBar>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 sm:size-11">
              <Scale className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="text-base font-bold text-foreground sm:text-lg">
                {selectedEntries.length}{' '}
                <span className="text-sm font-medium text-muted-foreground sm:text-base">
                  bundle{selectedEntries.length !== 1 ? 's' : ''} · {totalIssuedPcs} pcs
                </span>
              </p>
              <p className="truncate font-mono text-xs text-emerald-600 sm:text-sm">
                {totalGross} kg
                {selectedPlantName ? ` → ${selectedPlantName}` : ''}
              </p>
            </div>
          </div>
          <Button
            size="lg"
            disabled={!canConfirm}
            onClick={handleConfirm}
            className="w-full bg-emerald-600 shadow-soft hover:bg-emerald-700 sm:w-auto sm:min-w-[160px]"
          >
            {confirming ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Confirming…
              </>
            ) : (
              'Confirm Issue'
            )}
          </Button>
        </div>
      </StickyActionBar>
    </div>
  );
}
