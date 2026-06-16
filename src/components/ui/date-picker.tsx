'use client';

import { useId, useRef } from 'react';
import { Calendar } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  isValidDisplayDate,
  toDisplayDate,
  toIsoDateInputValue,
  parseDateValue,
} from '@/lib/format';

interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
}

export function DatePicker({
  id,
  value,
  onChange,
  className,
  placeholder = 'dd/mm/yyyy',
  required,
}: DatePickerProps) {
  const nativeId = useId();
  const nativeRef = useRef<HTMLInputElement>(null);

  function handleTextBlur() {
    const parsed = parseDateValue(value);
    if (parsed) {
      onChange(toDisplayDate(parsed));
    }
  }

  function handleNativeChange(e: React.ChangeEvent<HTMLInputElement>) {
    const iso = e.target.value;
    if (!iso) return;
    const [year, month, day] = iso.split('-').map(Number);
    onChange(toDisplayDate(new Date(year, month - 1, day)));
  }

  function openPicker() {
    nativeRef.current?.showPicker?.();
    nativeRef.current?.focus();
  }

  const invalid = Boolean(value) && !isValidDisplayDate(value);

  return (
    <div className={cn('relative', className)}>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={handleTextBlur}
        className="h-10 pr-10"
        aria-invalid={invalid || undefined}
        required={required}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        onClick={openPicker}
        aria-label="Open calendar"
      >
        <Calendar className="size-4" />
      </Button>
      <input
        ref={nativeRef}
        id={nativeId}
        type="date"
        value={toIsoDateInputValue(value)}
        onChange={handleNativeChange}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
      />
    </div>
  );
}
