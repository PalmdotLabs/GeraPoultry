'use client';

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
    <div className="admin-detail-stack">
      <section
        className="admin-panel admin-form-panel"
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
          className="admin-form"
          method="get"
          onSubmit={calculate}
          onChange={() => {
            setReport(null);
            setError(null);
          }}
        >
          <fieldset className="flock-form-section" disabled={pending}>
            <legend>Flock, shed and date</legend>
            <div className="flock-fields">
              <div className="field">
                <label htmlFor="hen-day-shed">Shed</label>
                <select
                  id="hen-day-shed"
                  name="shedId"
                  required
                  defaultValue=""
                >
                  <option value="" disabled>
                    Choose a shed
                  </option>
                  {placements.data.placements.map(({ shedId }) => (
                    <option key={shedId} value={shedId}>
                      {names.get(shedId) ?? shedId}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="hen-day-date">Collection date</label>
                <input id="hen-day-date" name="date" type="date" required />
              </div>
              <div className="field">
                <label htmlFor="hen-day-hens">
                  Live laying hens (optional)
                </label>
                <input
                  id="hen-day-hens"
                  name="liveLayingHens"
                  type="number"
                  min={0}
                  max={2147483647}
                  step={1}
                  aria-describedby="hen-day-hens-help"
                />
                <p id="hen-day-hens-help" className="field-hint">
                  Enter the observed laying-hen count for this flock, shed and
                  date.
                </p>
              </div>
            </div>
          </fieldset>
          {error && (
            <p className="form-message form-error" role="alert">
              {error}
            </p>
          )}
          <div className="admin-form-actions">
            <button
              type="submit"
              className="button button-primary"
              disabled={pending}
            >
              {pending ? 'Calculating…' : 'Calculate hen-day rate'}
            </button>
          </div>
        </form>
      </section>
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
    <section
      className="admin-panel admin-form-panel"
      aria-labelledby="hen-day-result"
      role="status"
    >
      <div className="admin-panel-heading">
        <div>
          <h2 id="hen-day-result">Hen-day result</h2>
          <p>
            {shedName} · <time dateTime={report.date}>{report.date}</time>
          </p>
        </div>
      </div>
      <dl className="admin-detail-grid">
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
        <p className="field-hint">
          A rate requires a flock-linked collection and a positive same-day
          laying-hen count.
        </p>
      )}
    </section>
  );
}
