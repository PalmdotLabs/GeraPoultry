'use client';
import { Button } from '@/components/ui/button';
import { setInputValue } from '@/components/ui/input';
import { currentFarmDate } from '@/lib/server/report-date';
export function DatePresets({ submit = true }: { submit?: boolean }) {
  return (
    <div
      className="flex flex-wrap gap-1"
      role="group"
      aria-label="Quick date ranges"
    >
      {['Today', 'Last 7 days', 'This month'].map((label, i) => (
        <Button
          variant="ghost"
          size={submit ? 'default' : 'sm'}
          type="button"
          key={label}
          onClick={(e) => {
            const form = e.currentTarget.form;
            const start = form?.elements.namedItem('from');
            const end = form?.elements.namedItem('to');
            if (
              !form ||
              !(start instanceof HTMLInputElement) ||
              !(end instanceof HTMLInputElement)
            )
              return;
            const today = currentFarmDate();
            const day = new Date(today + 'T00:00:00Z');
            if (i === 1) day.setUTCDate(day.getUTCDate() - 6);
            if (i === 2) day.setUTCDate(1);
            setInputValue(start, day.toISOString().slice(0, 10));
            setInputValue(end, today);
            if (submit) form.requestSubmit();
          }}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
