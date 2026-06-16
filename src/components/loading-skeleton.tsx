import { cn } from '@/lib/utils';

export function LoadingSkeleton({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('space-y-2', className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="shimmer h-12 rounded-lg" />
      ))}
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="glass-card shimmer h-[108px] rounded-xl" />
      ))}
    </div>
  );
}

export function CardSkeleton() {
  return <StatCardSkeleton />;
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="data-table-wrap">
      <div className="shimmer h-11 border-b" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="shimmer h-14 border-t" />
      ))}
    </div>
  );
}
