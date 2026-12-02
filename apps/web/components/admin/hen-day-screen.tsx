'use client';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
import { FormFeedback } from '@/components/admin/form-feedback';
import { Button } from '@/components/ui/button';

import { useCallback, useState, type FormEvent } from 'react';
import { henDayQuerySchema, type HenDayReport } from '@poultry/validation';
import { adminApi } from './admin-api';
import {
  AdminErrorState,
  AdminForbiddenState,
  AdminLoadingState,
} from './admin-states';
import { useAdminData } from './use-admin-data';

export function HenDayScreen({
  flockId,
  canReadSetup,
}: {
  flockId: string;
  canReadSetup: boolean;
}) {
  const path = `/flocks/${flockId}/hen-day`;
  const loadPlacements = useCallback(
    (signal: AbortSignal) => adminApi.getFlockLiveCounts(flockId, { signal }),
    [flockId],
  );
  const loadSheds = useCallback(
    (signal: AbortSignal) =>
      canReadSetup
        ? adminApi.listFarmSetup('sheds', { signal })
        : Promise.resolve([]),
    [canReadSetup],
  );
  const placements = useAdminData(loadPlacements, path);
  const sheds = useAdminData(loadSheds, path);
  const [report, setReport] = useState<HenDayReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const names = new Map(sheds.data?.map(({ id, name }) => [id, name]));

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setReport(null);
    setError(null);
    const form = new FormData(event.currentTarget);
    const rawCount = form.get('liveLayingHens');
    const input = henDayQuerySchema.safeParse({
      date: form.get('date'),
      shedId: form.get('shedId'),
      liveLayingHens: rawCount === '' ? undefined : Number(rawCount),
    });
    if (!input.success) {
      setError(
        'Choose a shed and date, and use a whole number for the count if provided.',
      );
      return;
    }
    setPending(true);
    try {
      setReport(await adminApi.getHenDayReport(flockId, input.data));
    } catch (caught) {
      setError(
        placements.handleError(
          caught,
          'Could not calculate hen-day production. Try again.',
        ),
      );
    } finally {
      setPending(false);
    }
  }

  if (placements.terminalStatus === 'forbidden') return <AdminForbiddenState />;
  if (placements.terminalStatus === 'redirecting')
    return <AdminLoadingState title="Returning to sign in" redirecting />;
  if (placements.loading)
    return <AdminLoadingState title="Loading shed placements" />;
  if (placements.error || !placements.data) {
    return (
      <AdminErrorState
        title="Could not load shed placements"
        message={placements.error ?? 'Try loading the shed placements again.'}
        onRetry={placements.reload}
      />
    );
  }

  return (
    <div className="grid min-w-0 gap-4">
      <AdminPanel
        
        aria-label="Hen-day inputs"
      >
        {sheds.error && sheds.terminalStatus === null && (
          <AdminErrorState
            title="Could not load shed names"
            message="Showing shed IDs."
            onRetry={sheds.reload}
          />
        )}
        <form
          className="grid min-w-0 gap-4"
          method="get"
          onSubmit={calculate}
          onChange={() => {
            setReport(null);
            setError(null);
          }}
        >
          <fieldset className="m-0 grid min-w-0 gap-4 p-0 [&>legend]:mb-2 [&>legend]:text-sm [&>legend]:font-semibold" disabled={pending}>
            <legend>Flock, shed and date</legend>
            <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] items-start gap-4">
              <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                <Label htmlFor="hen-day-shed">Shed</Label>
                <NativeSelect
                  id="hen-day-shed"
                  name="shedId"
                  required
                  defaultValue=""
                >
                  <NativeSelectOption value="" disabled>
                    Choose a shed
                  </NativeSelectOption>
                  {placements.data.placements.map(({ shedId }) => (
                    <NativeSelectOption key={shedId} value={shedId}>
                      {names.get(shedId) ?? shedId}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                <Label htmlFor="hen-day-date">Collection date</Label>
                <Input id="hen-day-date" name="date" type="date" required />
              </div>
              <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                <Label htmlFor="hen-day-hens">
                  Live laying hens (optional)
                </Label>
                <Input
                  id="hen-day-hens"
                  name="liveLayingHens"
                  type="number"
                  min={0}
                  max={2147483647}
                  step={1}
                  aria-describedby="hen-day-hens-help"
                />
                <p id="hen-day-hens-help" className="text-sm font-normal text-muted-foreground">
                  Enter the observed laying-hen count for this flock, shed and
                  date.
                </p>
              </div>
            </div>
          </fieldset>
          {error && (
            <FormFeedback tone="error"  role="alert">
              {error}
            </FormFeedback>
          )}
          <div className="flex flex-wrap items-center gap-3 border-t pt-4">
            <Button
              type="submit"
              
              disabled={pending}
            >
              {pending ? 'Calculating…' : 'Calculate hen-day rate'}
            </Button>
          </div>
        </form>
      </AdminPanel>
      {report && (
        <HenDayResult
          report={report}
          shedName={names.get(report.shedId) ?? report.shedId}
        />
      )}
    </div>
  );
}

function HenDayResult({
  report,
  shedName,
}: {
  report: HenDayReport;
  shedName: string;
}) {
  const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
  return (
    <AdminPanel
      
      aria-labelledby="hen-day-result"
      role="status"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
        <div>
          <h2 className="text-lg font-semibold tracking-tight" id="hen-day-result">Hen-day result</h2>
          <p>
            {shedName} · <time dateTime={report.date}>{report.date}</time>
          </p>
        </div>
      </div>
      <dl className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 [&_dd]:m-0 [&_dd]:wrap-anywhere [&_dd]:font-medium [&_dt]:text-sm [&_dt]:text-muted-foreground [&>div]:min-w-0 [&>div]:rounded-md [&>div]:bg-muted/45 [&>div]:p-3">
        <div>
          <dt>Eggs laid</dt>
          <dd>
            {report.eggsLaid === null
              ? 'No collections'
              : number.format(report.eggsLaid)}
          </dd>
        </div>
        <div>
          <dt>Live laying hens</dt>
          <dd>
            {report.liveLayingHens === null
              ? 'Count missing'
              : number.format(report.liveLayingHens)}
          </dd>
        </div>
        <div>
          <dt>Provisional hen-day rate</dt>
          <dd>
            {report.ratePercent === null
              ? 'Unavailable'
              : `${number.format(report.ratePercent)}%`}
          </dd>
        </div>
      </dl>
      {report.ratePercent === null && (
        <p className="text-sm font-normal text-muted-foreground">
          A rate requires a flock-linked collection and a positive same-day
          laying-hen count.
        </p>
      )}
    </AdminPanel>
  );
}
