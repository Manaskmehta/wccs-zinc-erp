import Link from 'next/link';
import { LucideIcon, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface QuickActionTileProps {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  className?: string;
}

export function QuickActionTile({ href, label, description, icon: Icon, className }: QuickActionTileProps) {
  return (
    <Link
      href={href}
      className={cn(
        'group flex items-center gap-4 rounded-xl border border-border/60 bg-card p-4 shadow-sm transition-all duration-200',
        'hover:border-primary/30 hover:bg-primary/[0.02] hover:shadow-soft',
        className
      )}
    >
      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
        <Icon className="size-5" strokeWidth={1.75} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
    </Link>
  );
}
