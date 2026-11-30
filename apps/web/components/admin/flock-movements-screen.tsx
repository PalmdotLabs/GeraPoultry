'use client';

import { useCallback, useRef, useState, type FormEvent } from 'react';
import { ApiClientError } from '@poultry/api-client';
import { recordFlockMovementRequestSchema } from '@poultry/validation';
import { adminApi } from './admin-api';
import {
  AdminErrorState,
  AdminForbiddenState,
  AdminLoadingState,
} from './admin-states';
import { useAdminData } from './use-admin-data';

export function FlockMovementsScreen({
  flockId,
  canReadSetup,
  canMove,
}: {
  flockId: string;
  canReadSetup: boolean;
  canMove: boolean;
}) {
  const path = `/flocks/${flockId}/movements`;
  const loadHistory = useCallback(
    (signal: AbortSignal) => adminApi.listFlockMovements(flockId, { signal }),
    [flockId],
  );
  const loadCounts = useCallback(
    (signal: AbortSignal) =>
      canMove && canReadSetup
        ? adminApi.getFlockLiveCounts(flockId, { signal })
        : Promise.resolve(null),
    [flockId, canMove, canReadSetup],
  );
  const loadSheds = useCallback(
    (signal: AbortSignal) =>
      canReadSetup
        ? adminApi.listFarmSetup('sheds', { signal })
        : Promise.resolve([]),
    [canReadSetup],
  );
  const history = useAdminData(loadHistory, path);
  const counts = useAdminData(loadCounts, path);
  const sheds = useAdminData(loadSheds, path);
  const [sourceId, setSourceId] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const attempt = useRef<{ payload: string; id: string } | null>(null);

  const shedNames = new Map(sheds.data?.map(({ id, name }) => [id, name]));
  const shedLabel = (id: string) => shedNames.get(id) ?? id;
  const sources =
    counts.data?.placements.filter(({ liveBirdCount }) => liveBirdCount > 0) ??
    [];
  const ready = counts.data && sheds.data && !counts.loading && !sheds.loading;

  async function move(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !ready) return;
    setSaved(false);
    setError(null);
    const form = event.currentTarget;
    const fields = new FormData(form);
    const input = recordFlockMovementRequestSchema.safeParse({
      sourceShedId: fields.get('sourceShedId'),
      destinationShedId: fields.get('destinationShedId'),
      movementDate: fields.get('movementDate'),
      birdCount: Number(fields.get('birdCount')),
      submissionId: attempt.current?.id ?? crypto.randomUUID(),
    });
    if (!input.success) {
      setError(
        'Choose different sheds, a valid date, and a positive whole bird count.',
      );
      return;
    }
    const { submissionId, ...details } = input.data;
    const payload = JSON.stringify(details);
    const id =
      attempt.current && attempt.current.payload !== payload
        ? crypto.randomUUID()
        : submissionId;
    attempt.current = { payload, id };
    setPending(true);
    try {
      await adminApi.recordFlockMovement(flockId, {
        ...details,
        submissionId: id,
      });
      attempt.current = null;
      form.reset();
      setSourceId('');
      setSaved(true);
      counts.reload();
      history.reload();
    } catch (caught) {
      if (
        caught instanceof ApiClientError &&
        (caught.status === null ||
          caught.status >= 500 ||
          caught.code === 'INVALID_RESPONSE')
      ) {
        setError('Could not confirm the move. Retry with the same details.');
      } else {
        setError(
          counts.handleError(caught, 'Could not move birds. Try again.', {
            source: 'mutation',
          }),
        );
        if (caught instanceof ApiClientError && caught.status === 409)
          counts.reload();
      }
    } finally {
      setPending(false);
    }
  }

  if (history.terminalStatus === 'forbidden')
    return <AdminForbiddenState permission="flocks.read" />;
  if (
    [
      history.terminalStatus,
      counts.terminalStatus,
      sheds.terminalStatus,
    ].includes('redirecting')
  ) {
    return <AdminLoadingState title="Returning to sign in" redirecting />;
  }

  return (
    <div className="admin-detail-stack">
      {canMove && !canReadSetup && (
        <p className="form-message form-error" role="alert">
          Recording a move requires shed setup read access.
        </p>
      )}
      {canMove && canReadSetup && (
        <section
          className="admin-panel admin-form-panel"
          aria-labelledby="move-birds-heading"
        >
          <div className="admin-panel-heading">
            <h2 id="move-birds-heading">Move birds</h2>
          </div>
          {saved && (
            <p className="form-message form-success" role="status">
              Bird movement recorded.
            </p>
          )}
          {counts.error && (
            <AdminErrorState
              title="Could not load live counts"
              message={counts.error}
              onRetry={counts.reload}
            />
          )}
          {sheds.error && (
            <AdminErrorState
              title="Could not load sheds"
              message={sheds.error}
              onRetry={sheds.reload}
            />
          )}
          {(counts.loading || sheds.loading) && !counts.data && (
            <AdminLoadingState title="Loading sheds and counts" />
          )}
          {counts.data &&
          sheds.data &&
          (sources.length === 0 || sheds.data.length < 2) ? (
            <p className="admin-empty">
              {sources.length === 0
                ? 'No live birds are available to move.'
                : 'Set up another shed to record a movement.'}
            </p>
          ) : (
            counts.data &&
            sheds.data && (
              <form
                className="admin-form"
                method="post"
                onSubmit={move}
                onChange={() => {
                  setSaved(false);
                  setError(null);
                }}
              >
                {error && (
                  <p className="form-message form-error" role="alert">
                    {error}
                  </p>
                )}
                <fieldset
                  className="flock-form-section"
                  disabled={pending || !ready}
                >
                  <legend className="sr-only">Movement details</legend>
                  <div className="flock-fields">
                    <div className="field">
                      <label htmlFor="move-source">Source shed</label>
                      <select
                        id="move-source"
                        name="sourceShedId"
                        value={sourceId}
                        required
                        onChange={(event) => setSourceId(event.target.value)}
                      >
                        <option value="" disabled>
                          Choose a source
                        </option>
                        {sources.map(({ shedId, liveBirdCount }) => (
                          <option key={shedId} value={shedId}>
                            {shedLabel(shedId)} · {liveBirdCount} live
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="move-destination">Destination shed</label>
                      <select
                        id="move-destination"
                        name="destinationShedId"
                        defaultValue=""
                        required
                      >
                        <option value="" disabled>
                          Choose a destination
                        </option>
                        {sheds.data.map(({ id, name }) => (
                          <option
                            key={id}
                            value={id}
                            disabled={id === sourceId}
                          >
                            {name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="move-date">Movement date</label>
                      <input
                        id="move-date"
                        name="movementDate"
                        type="date"
                        required
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="move-count">Birds to move</label>
                      <input
                        id="move-count"
                        name="birdCount"
                        type="number"
                        min={1}
                        max={2147483647}
                        step={1}
                        required
                      />
                    </div>
                  </div>
                </fieldset>
                <div className="admin-form-actions">
                  <button
                    className="button button-primary"
                    type="submit"
                    disabled={pending || !ready}
                  >
                    {pending ? 'Moving…' : 'Record movement'}
                  </button>
                </div>
              </form>
            )
          )}
        </section>
      )}
      <section
        className="admin-panel"
        aria-labelledby="movement-history-heading"
        aria-busy={history.loading}
      >
        <div className="admin-panel-heading">
          <h2 id="movement-history-heading">Recent movements</h2>
        </div>
        {history.loading && !history.data && (
          <AdminLoadingState title="Loading movements" />
        )}
        {history.error && (
          <AdminErrorState
            title="Could not load movements"
            message={history.error}
            onRetry={history.reload}
          />
        )}
        {history.data &&
          (history.data.movements.length ? (
            <div className="admin-table-wrap">
              <table className="admin-table flock-counts-table">
                <caption className="sr-only">Latest 50 shed transfers</caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Source</th>
                    <th scope="col">Destination</th>
                    <th scope="col">Birds</th>
                  </tr>
                </thead>
                <tbody>
                  {history.data.movements.map((row) => (
                    <tr key={row.id}>
                      <th scope="row">
                        <time dateTime={row.movementDate}>
                          {row.movementDate}
                        </time>
                      </th>
                      <td>{shedLabel(row.sourceShedId)}</td>
                      <td>{shedLabel(row.destinationShedId)}</td>
                      <td>{row.birdCount.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="admin-empty">No movements recorded yet.</p>
          ))}
      </section>
    </div>
  );
}
