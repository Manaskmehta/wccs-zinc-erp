import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Step {
  label: string;
  description?: string;
}

interface StepProgressProps {
  steps: Step[];
  currentStep: number;
  className?: string;
}

export function StepProgress({ steps, currentStep, className }: StepProgressProps) {
  return (
    <div className={cn('flex flex-wrap items-center justify-center gap-1 sm:justify-start sm:gap-2', className)}>
      {steps.map((step, i) => {
        const done = i < currentStep;
        const active = i === currentStep;
        return (
          <div key={step.label} className="flex items-center gap-2">
            {i > 0 && <div className="hidden h-px w-6 bg-border sm:block" />}
            <div className="flex items-center gap-2 rounded-lg px-2 py-1.5">
              <span
                className={cn(
                  'step-dot',
                  done && 'step-dot-done',
                  active && 'step-dot-active',
                  !done && !active && 'step-dot-pending'
                )}
              >
                {done ? <Check className="size-3.5" /> : i + 1}
              </span>
              <div className="hidden sm:block">
                <p className={cn('text-xs font-semibold', active ? 'text-foreground' : 'text-muted-foreground')}>
                  {step.label}
                </p>
                {step.description && active && (
                  <p className="text-[10px] text-muted-foreground">{step.description}</p>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
