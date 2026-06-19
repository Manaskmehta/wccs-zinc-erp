'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import useSWR from 'swr';
import { toast } from 'sonner';
import { Upload, Loader2, FileSpreadsheet, CheckCircle2 } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { StepProgress } from '@/components/ui/step-progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { INWARD_IMPORT_LOCATION_ITEMS, INWARD_MAKES, isValidBundleGrossWeight, validateBundleWeights, BUNDLE_GROSS_WEIGHT_MIN_KG, BUNDLE_GROSS_WEIGHT_MAX_KG } from '@/lib/inward';
import { PackingSlipRow, Vendor, InwardImportLocation, InwardMake } from '@/types';
import { sumGrossKg, todayDisplayDate, isValidDisplayDate } from '@/lib/format';
import { DatePicker } from '@/components/ui/date-picker';
import { cn } from '@/lib/utils';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

const STEPS = [
  { label: 'Invoice', description: 'Vendor & invoice details' },
  { label: 'Upload', description: 'Packing slip Excel' },
  { label: 'Preview', description: 'Review parsed rows' },
  { label: 'Confirm', description: 'Save to inventory' },
];

export default function NewInwardPage() {
  const router = useRouter();
  const { data: vendorData } = useSWR('/api/vendors', fetcher);

  const [vendorId, setVendorId] = useState('');
  const [make, setMake] = useState<InwardMake | ''>('');
  const [inwardLocation, setInwardLocation] = useState<InwardImportLocation | ''>('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayDisplayDate());
  const [rows, setRows] = useState<PackingSlipRow[] | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const vendors: Vendor[] = vendorData?.vendors ?? [];

  const vendorItems = useMemo(
    () => vendors.map((v) => ({ value: v.vendor_id, label: v.vendor_name })),
    [vendors]
  );
  const makeItems = useMemo(
    () => INWARD_MAKES.map((m) => ({ value: m, label: m.toUpperCase() })),
    []
  );

  const currentStep = useMemo(() => {
    if (rows?.length) return 2;
    if (vendorId && make && inwardLocation && invoiceNo && invoiceDate) return 1;
    return 0;
  }, [rows, vendorId, make, inwardLocation, invoiceNo, invoiceDate]);

  const resetAll = useCallback(() => {
    setVendorId('');
    setMake('');
    setInwardLocation('');
    setInvoiceNo('');
    setInvoiceDate(todayDisplayDate());
    setRows(null);
    setErrors({});
  }, []);

  async function handleFile(file: File) {
    if (!file.name.endsWith('.xlsx')) {
      toast.error('Only .xlsx files are supported');
      return;
    }
    setParsing(true);
    setRows(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/inward/parse', { method: 'POST', body: formData });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail ?? json.error ?? 'Failed to parse file');
      if (json.rows.length === 0) {
        toast.error('No valid bundle rows found in the file');
        return;
      }
      setRows(json.rows);
      toast.success(`Parsed ${json.total} bundle rows`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to parse file');
    } finally {
      setParsing(false);
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  function onFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  }

  async function handleSave() {
    const newErrors: Record<string, string> = {};
    if (!vendorId) newErrors.vendor = 'Vendor is required';
    if (!make) newErrors.make = 'Make is required';
    if (!inwardLocation) newErrors.inward_location = 'Inward location is required';
    if (!invoiceNo.trim()) newErrors.invoice_no = 'Invoice number is required';
    if (!invoiceDate || !isValidDisplayDate(invoiceDate)) {
      newErrors.invoice_date = 'Enter a valid date (dd/mm/yyyy)';
    }
    if (!rows?.length) newErrors.rows = 'Upload and parse a packing slip first';
    const weightError = rows?.length ? validateBundleWeights(rows) : null;
    if (weightError) newErrors.rows = weightError;
    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    setSaving(true);
    try {
      const res = await fetch('/api/inward/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vendor_id: vendorId,
          make,
          inward_location: inwardLocation,
          invoice_no: invoiceNo.trim(),
          invoice_date: invoiceDate,
          rows,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail ?? json.error ?? 'Failed to save inward');
      toast.success(`${json.saved} bundles saved successfully`);
      router.push('/inward');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save inward');
    } finally {
      setSaving(false);
    }
  }

  const totalGross = rows ? sumGrossKg(rows) : '0';
  const weightValidationError = rows?.length ? validateBundleWeights(rows) : null;

  return (
    <div className="space-y-8 min-w-0 overflow-x-hidden">
      <PageHeader
        title="New Inward"
        description="Import a vendor packing slip, preview bundle rows, and add them to live stock."
        breadcrumbs={[
          { label: 'Inward', href: '/inward' },
          { label: 'New Inward' },
        ]}
      />

      <div className="glass-card px-6 py-4">
        <StepProgress steps={STEPS} currentStep={currentStep} />
      </div>

      <SectionCard title="Step 1 — Invoice Details" description="Vendor, make, location, and invoice reference">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 [&>*]:min-w-0">
          <div className="space-y-2">
            <Label>Vendor *</Label>
            <Select
              value={vendorId}
              onValueChange={(v) => setVendorId(v ?? '')}
              items={vendorItems}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue placeholder="Select vendor" />
              </SelectTrigger>
              <SelectContent>
                {vendors.map((v) => (
                  <SelectItem key={v.vendor_id} value={v.vendor_id}>
                    {v.vendor_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.vendor && <p className="text-sm text-destructive">{errors.vendor}</p>}
          </div>
          <div className="space-y-2">
            <Label>Make *</Label>
            <Select
              value={make}
              onValueChange={(v) => setMake((v as InwardMake) ?? '')}
              items={makeItems}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue placeholder="Select make" />
              </SelectTrigger>
              <SelectContent>
                {INWARD_MAKES.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m.toUpperCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.make && <p className="text-sm text-destructive">{errors.make}</p>}
          </div>
          <div className="space-y-2">
            <Label>Inward Location *</Label>
            <Select
              value={inwardLocation}
              onValueChange={(v) => setInwardLocation((v as InwardImportLocation) ?? '')}
              items={INWARD_IMPORT_LOCATION_ITEMS}
            >
              <SelectTrigger className="h-10 w-full">
                <SelectValue placeholder="Select location" />
              </SelectTrigger>
              <SelectContent>
                {INWARD_IMPORT_LOCATION_ITEMS.map((loc) => (
                  <SelectItem key={loc.value} value={loc.value}>
                    {loc.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.inward_location && <p className="text-sm text-destructive">{errors.inward_location}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="invoice_no">Invoice No. *</Label>
            <Input id="invoice_no" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className="h-10 font-mono" placeholder="INV-2024-001" />
            {errors.invoice_no && <p className="text-sm text-destructive">{errors.invoice_no}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="invoice_date">Invoice Date *</Label>
            <DatePicker
              id="invoice_date"
              value={invoiceDate}
              onChange={setInvoiceDate}
              required
            />
            {errors.invoice_date && <p className="text-sm text-destructive">{errors.invoice_date}</p>}
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Step 2 — Upload Packing Slip" description="Vendor Excel (.xlsx) with batch and quantity columns">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={cn('dropzone', dragOver ? 'dropzone-active' : 'dropzone-idle', parsing && 'pointer-events-none opacity-60')}
        >
          {parsing ? (
            <>
              <Loader2 className="mb-3 size-12 animate-spin text-primary" />
              <p className="text-sm font-medium text-foreground">Parsing Excel file…</p>
              <p className="text-xs text-muted-foreground">Extracting bundle rows</p>
            </>
          ) : (
            <>
              <div className="mb-4 flex size-16 items-center justify-center rounded-2xl bg-primary/10">
                <FileSpreadsheet className="size-8 text-primary" strokeWidth={1.5} />
              </div>
              <p className="mb-1 text-base font-semibold text-foreground">Drop your packing slip here</p>
              <p className="mb-5 text-sm text-muted-foreground">
                Supports .xlsx — Sr. No., Batch No., Bundle No., Net Quantity (MT or kg)
                <span className="mt-1 block text-xs">
                  Gross Qty is optional; when omitted, Net Quantity is used. Values under 100 are treated as MT.
                  Gross weight per bundle must be {BUNDLE_GROSS_WEIGHT_MIN_KG}–{BUNDLE_GROSS_WEIGHT_MAX_KG} kg.
                </span>
              </p>
              <label className={cn(buttonVariants({ variant: 'outline' }), 'inline-flex cursor-pointer items-center shadow-sm')}>
                <Upload className="mr-2 size-4" />
                Browse File
                <input type="file" accept=".xlsx" className="hidden" onChange={onFileInput} />
              </label>
            </>
          )}
        </div>
        {errors.rows && <p className="mt-3 text-sm text-destructive">{errors.rows}</p>}
      </SectionCard>

      {rows && rows.length > 0 && (
        <SectionCard
          title={`Step 3 — Preview (${rows.length} bundles)`}
          description={`Verify parsed data. Each bundle gross weight must be ${BUNDLE_GROSS_WEIGHT_MIN_KG}–${BUNDLE_GROSS_WEIGHT_MAX_KG} kg.`}
          noPadding
          action={
            <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              {totalGross} kg gross
            </div>
          }
        >
          <div className="max-h-[420px] overflow-y-auto overflow-x-hidden">
            <div className="data-table-wrap rounded-none border-0 border-b">
              <table>
                <thead>
                  <tr>
                    <th>Sr.</th>
                    <th className="cell-clip">Batch No.</th>
                    <th className="cell-clip">Bundle No.</th>
                    <th className="text-right">Net (kg)</th>
                    <th className="text-right">Gross (kg)</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const validWeight = isValidBundleGrossWeight(row.gross_qty_kg);
                    return (
                    <tr key={i} className={cn(!validWeight && 'bg-destructive/5')}>
                      <td className="text-muted-foreground">{row.sr_no}</td>
                      <td className="cell-clip font-mono text-xs">{row.batch_no}</td>
                      <td className="cell-clip font-medium">{row.ingot_batch_no}</td>
                      <td className="text-right font-mono text-xs">{row.net_qty_kg}</td>
                      <td className={cn('text-right font-mono text-xs font-semibold', !validWeight && 'text-destructive')}>
                        {row.gross_qty_kg}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <div className="flex flex-col gap-4 border-t border-border/60 bg-muted/20 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex flex-col gap-1 text-sm">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-emerald-500" />
                <span>
                  <strong>{rows.length}</strong> bundles ready · <strong className="font-mono">{totalGross}</strong> kg total
                </span>
              </div>
              {weightValidationError && (
                <p className="text-sm text-destructive">{weightValidationError}</p>
              )}
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:gap-3">
              <Button variant="outline" onClick={resetAll} disabled={saving} className="w-full sm:w-auto">
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={saving || Boolean(weightValidationError)} className="w-full bg-emerald-600 shadow-soft hover:bg-emerald-700 sm:w-auto">
                {saving ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  'Confirm & Save'
                )}
              </Button>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
