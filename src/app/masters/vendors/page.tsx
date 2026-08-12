'use client';

import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { toast } from 'sonner';
import { Truck, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { SearchInput, matchesQuery } from '@/components/ui/search-input';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/loading-skeleton';
import { formatDate } from '@/lib/format';
import { Vendor } from '@/types';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export default function VendorsPage() {
  const { data, isLoading, mutate } = useSWR('/api/vendors', fetcher);
  const [vendorName, setVendorName] = useState('');
  const [gstNo, setGstNo] = useState('');
  const [contact, setContact] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState('');

  const vendors: Vendor[] = data?.vendors ?? [];
  const filteredVendors = useMemo(
    () =>
      vendors.filter((v) =>
        matchesQuery(query, v.vendor_name, v.gst_no, v.contact, formatDate(v.created_at))
      ),
    [vendors, query]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!vendorName.trim()) {
      setError('Vendor name is required');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/vendors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vendor_name: vendorName.trim(), gst_no: gstNo, contact }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail ?? json.error ?? 'Failed to add vendor');
      toast.success('Vendor added successfully');
      setVendorName('');
      setGstNo('');
      setContact('');
      mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add vendor');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Vendors"
        description="Manage supplier master data for inward packing slips and invoices."
        breadcrumbs={[{ label: 'Masters', href: '/masters/vendors' }, { label: 'Vendors' }]}
      />

      <SectionCard title="Add Vendor" description="Register a new zinc ingot supplier">
        <form onSubmit={handleSubmit} className="grid gap-5 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="vendor_name">Vendor Name *</Label>
            <Input id="vendor_name" value={vendorName} onChange={(e) => setVendorName(e.target.value)} placeholder="e.g. Hindustan Zinc Ltd." className="h-10" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="gst_no">GST No.</Label>
            <Input id="gst_no" value={gstNo} onChange={(e) => setGstNo(e.target.value)} placeholder="22AAAAA0000A1Z5" className="h-10 font-mono text-sm" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="contact">Contact</Label>
            <Input id="contact" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Phone or email" className="h-10" />
          </div>
          {error && <p className="text-sm text-destructive sm:col-span-3">{error}</p>}
          <div className="sm:col-span-3">
            <Button type="submit" disabled={submitting} className="shadow-soft">
              <Plus className="mr-2 size-4" />
              {submitting ? 'Adding…' : 'Add Vendor'}
            </Button>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        title="All Vendors"
        description={`${filteredVendors.length} of ${vendors.length} registered supplier${vendors.length !== 1 ? 's' : ''}`}
        action={
          vendors.length > 0 ? (
            <SearchInput value={query} onChange={setQuery} placeholder="Search name, GST, contact…" />
          ) : undefined
        }
        noPadding
      >
        {isLoading ? (
          <div className="p-6">
            <TableSkeleton />
          </div>
        ) : vendors.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="No vendors yet"
            description="Add your first supplier to start recording inward stock from packing slips."
          />
        ) : filteredVendors.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="No matching vendors"
            description={`No vendors match "${query}". Try a different search.`}
          />
        ) : (
          <div className="data-table-wrap rounded-none border-0 border-t">
            <table>
              <thead>
                <tr>
                  <th className="cell-clip">Vendor Name</th>
                  <th className="hidden sm:table-cell">GST No.</th>
                  <th className="hidden md:table-cell cell-clip">Contact</th>
                  <th className="hidden lg:table-cell">Added On</th>
                </tr>
              </thead>
              <tbody>
                {filteredVendors.map((v) => (
                  <tr key={v.vendor_id}>
                    <td className="cell-clip font-semibold text-foreground">{v.vendor_name}</td>
                    <td className="hidden sm:table-cell font-mono text-xs text-muted-foreground">{v.gst_no || '—'}</td>
                    <td className="hidden md:table-cell cell-clip text-muted-foreground">{v.contact || '—'}</td>
                    <td className="hidden lg:table-cell text-muted-foreground">{formatDate(v.created_at)}</td>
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
