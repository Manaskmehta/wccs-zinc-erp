import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  variant?: 'default' | 'success' | 'primary' | 'warning';
  className?: string;
}

const iconVariants = {
  default: 'bg-slate-100 text-slate-600',
  success: 'bg-emerald-50 text-emerald-600',
  primary: 'bg-primary/10 text-primary',
  warning: 'bg-amber-50 text-amber-600',
};

const valueVariants = {
  default: 'text-foreground',
  success: 'text-emerald-600',
  primary: 'text-primary',
  warning: 'text-amber-600',
};

export function StatCard({ label, value, subtext, icon: Icon, variant = 'default', className }: StatCardProps) {
  return (
    <div className={cn('glass-card group p-4 transition-all duration-200 hover:shadow-card sm:p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1 sm:space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">{label}</p>
          <p className={cn('font-mono text-2xl font-bold tabular-nums tracking-tight sm:text-3xl', valueVariants[variant])}>
            {value}
          </p>
          {subtext && <p className="text-xs text-muted-foreground">{subtext}</p>}
        </div>
        <div
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105',
            iconVariants[variant]
          )}
        >
          <Icon className="size-5" strokeWidth={1.75} />
        </div>
      </div>
    </div>
  );
}
