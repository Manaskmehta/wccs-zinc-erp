'use client';

import useSWR from 'swr';
import Link from 'next/link';
import { StatCardSkeleton } from '@/components/loading-skeleton';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { QuickActionTile } from '@/components/ui/quick-action-tile';
import { SectionCard } from '@/components/ui/section-card';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  Package,
  ArrowUpFromLine,
  Warehouse,
  Truck,
  Users,
  PackagePlus,
  ArrowUpRight,
  Activity,
} from 'lucide-react';
import { sumGrossKg, todayDisplayDate } from '@/lib/format';

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export default function DashboardPage() {
  const { data: inwardData, isLoading: inwardLoading } = useSWR('/api/inward/list', fetcher);
  const { data: stockData, isLoading: stockLoading } = useSWR('/api/issue/stock', fetcher);
  const { data: issuesData, isLoading: issuesLoading } = useSWR('/api/issues', fetcher);
  const { data: vendorsData, isLoading: vendorsLoading } = useSWR('/api/vendors', fetcher);

  const loading = inwardLoading || stockLoading || issuesLoading || vendorsLoading;

  const inward = inwardData?.inward ?? [];
  const stock = stockData?.stock ?? [];
  const issues = issuesData?.issues ?? [];
  const vendors = vendorsData?.vendors ?? [];

  const totalInward = inward.length;
  const inStock = stock.length;
  const totalIssued = inward.filter((r: { status: string }) => r.status === 'ISSUED').length;
  const stockGross = sumGrossKg(stock);
  const utilization = totalInward > 0 ? Math.round((totalIssued / totalInward) * 100) : 0;

  const today = `${new Date().toLocaleDateString('en-IN', { weekday: 'long' })}, ${todayDisplayDate()}`;

  if (loading) {
    return (
      <div>
        <PageHeader title="Dashboard" description="Loading inventory overview…" />
        <StatCardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Inventory Overview"
        description={`${today} — Track zinc ingot inward, stock levels, and plant issues in one place.`}
        actions={
          <>
            <Link href="/inward/new" className={cn(buttonVariants(), 'inline-flex items-center shadow-soft')}>
              <PackagePlus className="mr-2 size-4" />
              New Inward
            </Link>
            <Link href="/issue/new" className={cn(buttonVariants({ variant: 'outline' }), 'inline-flex items-center')}>
              <ArrowUpRight className="mr-2 size-4" />
              Issue Stock
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Inward" value={totalInward} subtext="Bundles received" icon={Package} variant="primary" />
        <StatCard
          label="Available Stock"
          value={inStock}
          subtext={`${stockGross} kg gross weight`}
          icon={Warehouse}
          variant="success"
        />
        <StatCard
          label="Issued"
          value={totalIssued}
          subtext={`${utilization}% of total inward`}
          icon={ArrowUpFromLine}
        />
        <StatCard label="Active Vendors" value={vendors.length} subtext={`${issues.length} issue records`} icon={Truck} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <SectionCard
          title="Quick Actions"
          description="Jump to common workflows"
          className="lg:col-span-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <QuickActionTile
              href="/inward/new"
              label="Import Packing Slip"
              description="Upload vendor Excel and confirm inward"
              icon={PackagePlus}
            />
            <QuickActionTile
              href="/issue/new"
              label="Issue to Plant"
              description="Select bundles and generate issue"
              icon={ArrowUpRight}
            />
            <QuickActionTile
              href="/stock"
              label="View Live Stock"
              description="Batch-wise available inventory"
              icon={Warehouse}
            />
            <QuickActionTile
              href="/masters/vendors"
              label="Manage Masters"
              description="Vendors and plants"
              icon={Users}
            />
          </div>
        </SectionCard>

        <SectionCard title="System Health" description="At a glance" className="lg:col-span-2">
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg bg-muted/40 px-4 py-3">
              <div className="flex items-center gap-2 text-sm">
                <Activity className="size-4 text-emerald-500" />
                <span className="font-medium">Stock utilization</span>
              </div>
              <span className="font-mono text-sm font-bold text-emerald-600">{utilization}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-500 transition-all duration-500"
                style={{ width: `${utilization}%` }}
              />
            </div>
            <div className="pt-1">
              <Link
                href="/masters/plants"
                className="flex items-center gap-2 rounded-lg border border-border/60 px-3 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground"
              >
                <Users className="size-3.5" />
                Manage Plants
              </Link>
            </div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
