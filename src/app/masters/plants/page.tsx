'use client';

import { useMemo, useState } from 'react';
import useSWR from 'swr';
import { toast } from 'sonner';
import { Factory, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { SearchInput, matchesQuery } from '@/components/ui/search-input';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/loading-skeleton';
import { formatDate } from '@/lib/format';
import { Plant } from '@/types';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export default function PlantsPage() {
  const { data, isLoading, mutate } = useSWR('/api/plants', fetcher);
  const [plantName, setPlantName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState('');

  const plants: Plant[] = data?.plants ?? [];
  const filteredPlants = useMemo(
    () => plants.filter((p) => matchesQuery(query, p.plant_name, formatDate(p.created_at))),
    [plants, query]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!plantName.trim()) {
      setError('Plant name is required');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/plants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plant_name: plantName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.detail ?? json.error ?? 'Failed to add plant');
      toast.success('Plant added successfully');
      setPlantName('');
      mutate();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add plant');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Plants"
        description="Plants that receive zinc ingot issues from your inventory."
        breadcrumbs={[{ label: 'Masters', href: '/masters/plants' }, { label: 'Plants' }]}
      />

      <SectionCard title="Add Plant" description="Register a new plant">
        <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-4">
          <div className="min-w-[0] flex-1 space-y-2">
            <Label htmlFor="plant_name">Plant Name *</Label>
            <Input
              id="plant_name"
              value={plantName}
              onChange={(e) => setPlantName(e.target.value)}
              placeholder="e.g. Plant A"
              className="h-10"
            />
          </div>
          <Button type="submit" disabled={submitting} className="h-10 shadow-soft">
            <Plus className="mr-2 size-4" />
            {submitting ? 'Adding…' : 'Add Plant'}
          </Button>
        </form>
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      </SectionCard>

      <SectionCard
        title="All Plants"
        description={`${filteredPlants.length} of ${plants.length} registered`}
        action={
          plants.length > 0 ? (
            <SearchInput value={query} onChange={setQuery} placeholder="Search plants…" />
          ) : undefined
        }
        noPadding
      >
        {isLoading ? (
          <div className="p-6">
            <TableSkeleton rows={5} />
          </div>
        ) : plants.length === 0 ? (
          <EmptyState icon={Factory} title="No plants yet" description="Add a plant before issuing stock." />
        ) : filteredPlants.length === 0 ? (
          <EmptyState
            icon={Factory}
            title="No matching plants"
            description={`No plants match "${query}". Try a different search.`}
          />
        ) : (
          <div className="data-table-wrap rounded-none border-0 border-t">
            <table>
              <thead>
                <tr>
                  <th className="cell-clip">Plant Name</th>
                  <th className="hidden sm:table-cell">Added On</th>
                </tr>
              </thead>
              <tbody>
                {filteredPlants.map((p) => (
                  <tr key={p.plant_id}>
                    <td className="cell-clip font-semibold text-foreground">{p.plant_name}</td>
                    <td className="hidden sm:table-cell text-muted-foreground">{formatDate(p.created_at)}</td>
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
