'use client';
import { ReportDownload } from '@/components/admin/report-download';

import {
  FormField,
  FormFields,
  FormSection,
} from '@/components/admin/form-layout';
import type { AdminRead } from '@/lib/server/admin-read';
import type { FarmSetupRecord, FlockLiveCounts } from '@poultry/validation';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { FormFeedback } from '@/components/admin/form-feedback';
import { Button } from '@/components/ui/button';

import { useState, type FormEvent } from 'react';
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
  canReadLayReport,
  placementsResult,
  shedsResult,
}: {
  flockId: string;
  canReadLayReport: boolean;
  placementsResult: AdminRead<FlockLiveCounts>;
  shedsResult: AdminRead<FarmSetupRecord[]>;
}) {
  const path = `/flocks/${flockId}/hen-day`;
  const placements = useAdminData(placementsResult, path);
  const sheds = useAdminData(shedsResult, path);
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
      <AdminPanel aria-label="Hen-day inputs">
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
          <FormSection disabled={pending}>
            <legend>Flock, shed and date</legend>
            <FormFields>
              <FormField>
                <Label htmlFor="hen-day-shed">Shed</Label>
                <FormSelect
                  id="hen-day-shed"
                  name="shedId"
                  required
                  defaultValue=""
                  placeholder="Choose a shed"
                >
                  {placements.data.placements.map(({ shedId }) => (
                    <SelectItem key={shedId} value={shedId}>
                      {names.get(shedId) ?? shedId}
                    </SelectItem>
                  ))}
                </FormSelect>
              </FormField>
              <FormField>
                <Label htmlFor="hen-day-date">Collection date</Label>
                <DatePicker id="hen-day-date" name="date" required />
              </FormField>
              <FormField>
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
                <p
                  id="hen-day-hens-help"
                  className="text-sm font-normal text-muted-foreground"
                >
                  Enter the observed laying-hen count for this flock, shed and
                  date.
                </p>
              </FormField>
            </FormFields>
          </FormSection>
          {error && (
            <FormFeedback tone="error" role="alert">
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
          canReadLayReport={canReadLayReport}
          report={report}
          shedName={names.get(report.shedId) ?? report.shedId}
        />
      )}
    </div>
  );
}

function HenDayResult({
  canReadLayReport,
  report,
  shedName,
}: {
  canReadLayReport: boolean;
  report: HenDayReport;
  shedName: string;
}) {
  const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
  return (
    <AdminPanel aria-labelledby="hen-day-result" role="status">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
        <div>
          <h2
            className="text-lg font-semibold tracking-tight"
            id="hen-day-result"
          >
            Hen-day result
          </h2>
          <p>
            {shedName} · <time dateTime={report.date}>{report.date}</time>
          </p>
        </div>
        <ReportDownload
          allowRange={canReadLayReport}
          path="/flocks"
          filters={{
            flock: report.flockId,
            shed: report.shedId,
            date: report.date,
            hens: report.liveLayingHens?.toString(),
          }}
        />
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
