import { cn } from '@/lib/utils';

interface StickyActionBarProps {
  children: React.ReactNode;
  className?: string;
}

/** Fixed bottom bar — full width on mobile, offset for sidebar on lg+ */
export function StickyActionBar({ children, className }: StickyActionBarProps) {
  return (
    <div
      className={cn(
        'fixed bottom-0 left-0 right-0 z-30 border-t border-border/60 bg-card px-4 py-3 shadow-[0_-4px_24px_-8px_rgba(0,0,0,0.1)] backdrop-blur-md sm:px-6 sm:py-4 lg:left-[260px] lg:px-10',
        className
      )}
    >
      <div className="mx-auto max-w-7xl">{children}</div>
    </div>
  );
}
