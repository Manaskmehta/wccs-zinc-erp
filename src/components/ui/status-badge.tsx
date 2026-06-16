'use client';

import { cn } from '@/lib/utils';

type StockStatus = 'IN_STOCK' | 'ISSUED';

export function StatusBadge({ status }: { status: StockStatus }) {
  const isStock = status === 'IN_STOCK';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
        isStock
          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
          : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
      )}
    >
      <span
        className={cn('size-1.5 rounded-full', isStock ? 'bg-emerald-500' : 'bg-slate-400')}
        aria-hidden
      />
      {status === 'IN_STOCK' ? 'In Stock' : 'Issued'}
    </span>
  );
}
