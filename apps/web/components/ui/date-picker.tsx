'use client';

import { useId, useRef, useState, type ComponentProps } from 'react';
import { CalendarIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Input, setInputValue } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';

function formatDate(date: Date) {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function parseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  return formatDate(date) === value ? date : undefined;
}

type DatePickerProps = Pick<
  ComponentProps<typeof Input>,
  'id' | 'name' | 'required' | 'disabled' | 'className' | 'aria-describedby'
> & {
  defaultValue?: string;
  label?: string;
  onDateChange?: (date: string) => void;
};

export function DatePicker({
  defaultValue,
  onDateChange,
  id,
  label,
  className,
  disabled,
  ...props
}: DatePickerProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Date>();

  function chooseDate(date: Date | undefined) {
    if (!date || !input.current || input.current.matches(':disabled')) return;
    setInputValue(input.current, formatDate(date));
    setOpen(false);
  }

  return (
    <>
      {label && <Label htmlFor={fieldId}>{label}</Label>}
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next && input.current?.matches(':disabled')) return;
          if (next) setSelected(parseDate(input.current?.value ?? ''));
          setOpen(next);
        }}
      >
        <PopoverAnchor asChild>
          <div className={cn('relative min-w-0', className)}>
            <Input
              {...props}
              id={fieldId}
              ref={input}
              type="text"
              disabled={disabled}
              className="pr-11"
              defaultValue={
                defaultValue && parseDate(defaultValue) ? defaultValue : ''
              }
              placeholder="YYYY-MM-DD"
              pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}"
              autoComplete="off"
              onInput={(event) => {
                const field = event.currentTarget;
                onDateChange?.(field.value);
                field.setCustomValidity(
                  field.value && !parseDate(field.value)
                    ? 'Enter a valid date as YYYY-MM-DD.'
                    : '',
                );
              }}
            />
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="absolute right-0.5 top-0.5"
                aria-label="Open calendar"
                disabled={disabled}
              >
                <CalendarIcon aria-hidden="true" />
              </Button>
            </PopoverTrigger>
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          className="w-auto p-0"
          aria-label="Calendar"
        >
          <Calendar
            mode="single"
            selected={selected}
            defaultMonth={selected}
            onSelect={chooseDate}
            autoFocus
            required
          />
        </PopoverContent>
      </Popover>
    </>
  );
}
