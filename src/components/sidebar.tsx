'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import {
  LayoutDashboard,
  Truck,
  Package,
  PackagePlus,
  ArrowUpFromLine,
  ArrowUpRight,
  Users,
  Warehouse,
  Hexagon,
} from 'lucide-react';

const navGroups = [
  {
    items: [{ href: '/', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Masters',
    items: [
      { href: '/masters/vendors', label: 'Vendors', icon: Truck },
      { href: '/masters/plants', label: 'Plants', icon: Users },
    ],
  },
  {
    label: 'Operations',
    items: [
      { href: '/inward', label: 'All Inward', icon: Package },
      { href: '/inward/new', label: 'New Inward', icon: PackagePlus },
      { href: '/issue', label: 'All Issues', icon: ArrowUpFromLine },
      { href: '/issue/new', label: 'New Issue', icon: ArrowUpRight },
      { href: '/stock', label: 'Live Stock', icon: Warehouse },
    ],
  },
];

interface SidebarProps {
  onNavigate?: () => void;
}

export function Sidebar({ onNavigate }: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="flex h-full flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div className="border-b border-sidebar-border px-4 py-4 sm:px-5 sm:py-5">
        <Link href="/" className="flex items-center gap-3" onClick={onNavigate}>
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary/20 ring-1 ring-sidebar-primary/30">
            <Hexagon className="size-5 text-sidebar-primary" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight tracking-tight text-white">WCCS Zinc ERP</p>
            <p className="truncate text-[11px] font-medium text-sidebar-foreground/50">West Coast Corrotech</p>
          </div>
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.label ?? 'main'} className="mb-5 last:mb-0">
            {group.label && (
              <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.12em] text-sidebar-foreground/40">
                {group.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        'group relative flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-all duration-150',
                        active
                          ? 'bg-sidebar-accent text-white shadow-sm'
                          : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-white'
                      )}
                    >
                      {active && (
                        <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-sidebar-primary" />
                      )}
                      <Icon
                        className={cn('size-4 shrink-0', active ? 'text-sidebar-primary' : 'opacity-70')}
                        strokeWidth={active ? 2 : 1.75}
                      />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border p-4">
        <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
          Quick actions
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/inward/new"
            onClick={onNavigate}
            className={cn(
              buttonVariants({ size: 'sm' }),
              'h-9 justify-center bg-sidebar-primary text-[11px] hover:bg-sidebar-primary/90'
            )}
          >
            + Inward
          </Link>
          <Link
            href="/issue/new"
            onClick={onNavigate}
            className={cn(
              buttonVariants({ variant: 'outline', size: 'sm' }),
              'h-9 justify-center border-sidebar-border bg-transparent text-[11px] text-sidebar-foreground hover:bg-sidebar-accent'
            )}
          >
            Issue
          </Link>
        </div>
      </div>
    </aside>
  );
}
