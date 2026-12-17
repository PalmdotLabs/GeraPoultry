'use client';

import { CalendarRange, Download, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { DatePresets } from './date-presets';
import { Button } from '@/components/ui/button';
import type { ReportLink } from '@/lib/report-links';

type Filters = Record<string, string | undefined>;

function rangeHint(path: ReportLink['href'], filters: Filters) {
  switch (path) {
    case '/flocks':
      if (filters.date)
        return 'Export the lay report using saved observations for this flock and shed. Preview counts are excluded.';
      return filters.flock
        ? 'Filter mortality records. Bird counts stay current.'
        : 'Filter flocks by arrival date. Bird counts stay current.';
    case '/ingredient-stock':
      return 'Include purchases in this period alongside current stock.';
    case '/egg-stock':
      return 'Filter cold storage movements. Stock stays current.';
    case '/receivables':
      return (filters.type && filters.type !== 'all') ||
        (filters.due && filters.due !== 'all')
        ? 'Filter open sales by sale date. Balances stay current.'
        : 'Filter sales by sale date and payments by receipt date. Balances stay current.';
    case '/tray-ledger':
    case '/reports/trays':
    case '/reports/sales':
      return 'Filter activity for this period. Balances stay current.';
    case '/reports/feed-stock':
    case '/feed-production':
    case '/feed-distribution':
      return 'Filter activity for this period. Stock stays current.';
    default:
      return 'Include both dates and keep the other report filters.';
  }
}

export function ReportDownload({
  path,
  filters = {},
  allowRange = true,
}: {
  path: ReportLink['href'];
  filters?: Filters;
  allowRange?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const showRange = allowRange && !filters.record;
  async function download(range?: { from: string; to: string }) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const params = new URLSearchParams();
      const lay = range && path === '/flocks' && filters.date;
      const selection = lay
        ? { pair: filters.flock + '/' + filters.shed }
        : filters;
      for (const [key, value] of Object.entries({ ...selection, ...range }))
        if (value) params.set(key, value);
      const report = lay ? 'lay' : path.split('/').at(-1);
      const response = await fetch(
        '/api/reports/' + report + '/pdf?' + params,
        { cache: 'no-store' },
      );
      if (
        !response.ok ||
        response.headers
          .get('Content-Type')
          ?.split(';')[0]
          .trim()
          .toLowerCase() !== 'application/pdf'
      ) {
        setError(
          response.status === 401
            ? 'Sign in again to download this report.'
            : response.status === 403
              ? 'You no longer have access to this report.'
              : response.status === 400
                ? 'Check your filters and try again.'
                : 'Could not prepare the PDF. Try again.',
        );
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download =
        response.headers
          .get('Content-Disposition')
          ?.match(/filename="([^"]+)"/)?.[1] ??
        'demo-poultry-app-' + report + '.pdf';
      link.click();
      setOpen(false);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setError(
        'Could not download the PDF. Check your connection and try again.',
      );
    } finally {
      setPending(false);
    }
  }
  const feedback = error && (
    <span role="alert" className="text-sm text-destructive">
      {error}
    </span>
  );
  return (
    <div className="grid justify-items-start gap-1">
      <div className="inline-flex">
        <Button
          type="button"
          variant="outline"
          className={showRange ? 'rounded-r-none' : undefined}
          onClick={() => download()}
          disabled={pending}
          aria-busy={pending}
        >
          {pending ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Download aria-hidden="true" />
          )}
          {pending ? 'Preparing PDF…' : 'Download PDF'}
        </Button>
        {showRange && (
          <Popover
            open={open}
            onOpenChange={(next) => {
              setError('');
              setOpen(next);
            }}
          >
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className="-ml-px rounded-l-none"
                disabled={pending}
                aria-label="PDF date range"
              >
                <CalendarRange aria-hidden="true" />
                Date range
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              collisionPadding={12}
              aria-label="PDF date range"
              className="w-80 max-w-[calc(100vw-2rem)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto"
            >
              <form
                className="grid gap-3"
                onInput={() => setError('')}
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  const from = String(form.get('from'));
                  const to = String(form.get('to'));
                  if (from > to) {
                    setError(
                      'The end date must be on or after the start date.',
                    );
                    return;
                  }
                  void download({ from, to });
                }}
              >
                <div>
                  <h2 className="font-semibold">PDF date range</h2>
                  <p className="text-sm text-muted-foreground">
                    {rangeHint(path, filters)}
                  </p>
                </div>
                <DatePicker
                  label="From"
                  name="from"
                  defaultValue={filters.from ?? filters.date}
                  required
                  disabled={pending}
                />
                <DatePicker
                  label="Through"
                  name="to"
                  defaultValue={filters.to ?? filters.date}
                  required
                  disabled={pending}
                />
                <DatePresets submit={false} />
                {feedback}
                <Button type="submit" disabled={pending} aria-busy={pending}>
                  <Download aria-hidden="true" />
                  {pending ? 'Preparing PDF…' : 'Download A4 PDF'}
                </Button>
              </form>
            </PopoverContent>
          </Popover>
        )}
      </div>
      {!open && feedback}
    </div>
  );
}
