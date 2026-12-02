'use client';
import { FormFeedback } from '@/components/admin/form-feedback';
import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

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
    <div className="grid min-w-0 gap-4">
      {canMove && !canReadSetup && (
        <FormFeedback tone="error"  role="alert">
          Recording a move requires shed setup read access.
        </FormFeedback>
      )}
      {canMove && canReadSetup && (
        <AdminPanel
          
          aria-labelledby="move-birds-heading"
        >
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
            <h2 className="text-lg font-semibold tracking-tight" id="move-birds-heading">Move birds</h2>
          </div>
          {saved && (
            <FormFeedback tone="success"  role="status">
              Bird movement recorded.
            </FormFeedback>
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
            <EmptyRecords >
              {sources.length === 0
                ? 'No live birds are available to move.'
                : 'Set up another shed to record a movement.'}
            </EmptyRecords>
          ) : (
            counts.data &&
            sheds.data && (
              <form
                className="grid min-w-0 gap-4"
                method="post"
                onSubmit={move}
                onChange={() => {
                  setSaved(false);
                  setError(null);
                }}
              >
                {error && (
                  <FormFeedback tone="error"  role="alert">
                    {error}
                  </FormFeedback>
                )}
                <fieldset
                  className="m-0 grid min-w-0 gap-4 p-0 [&>legend]:mb-2 [&>legend]:text-sm [&>legend]:font-semibold"
                  disabled={pending || !ready}
                >
                  <legend className="sr-only">Movement details</legend>
                  <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] items-start gap-4">
                    <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                      <Label htmlFor="move-source">Source shed</Label>
                      <NativeSelect
                        id="move-source"
                        name="sourceShedId"
                        value={sourceId}
                        required
                        onChange={(event) => setSourceId(event.target.value)}
                      >
                        <NativeSelectOption value="" disabled>
                          Choose a source
                        </NativeSelectOption>
                        {sources.map(({ shedId, liveBirdCount }) => (
                          <NativeSelectOption key={shedId} value={shedId}>
                            {shedLabel(shedId)} · {liveBirdCount} live
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </div>
                    <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                      <Label htmlFor="move-destination">Destination shed</Label>
                      <NativeSelect
                        id="move-destination"
                        name="destinationShedId"
                        defaultValue=""
                        required
                      >
                        <NativeSelectOption value="" disabled>
                          Choose a destination
                        </NativeSelectOption>
                        {sheds.data.map(({ id, name }) => (
                          <NativeSelectOption
                            key={id}
                            value={id}
                            disabled={id === sourceId}
                          >
                            {name}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </div>
                    <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                      <Label htmlFor="move-date">Movement date</Label>
                      <Input
                        id="move-date"
                        name="movementDate"
                        type="date"
                        required
                      />
                    </div>
                    <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                      <Label htmlFor="move-count">Birds to move</Label>
                      <Input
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
                <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                  <Button
                    
                    type="submit"
                    disabled={pending || !ready}
                  >
                    {pending ? 'Moving…' : 'Record movement'}
                  </Button>
                </div>
              </form>
            )
          )}
        </AdminPanel>
      )}
      <AdminPanel
        
        aria-labelledby="movement-history-heading"
        aria-busy={history.loading}
      >
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
          <h2 className="text-lg font-semibold tracking-tight" id="movement-history-heading">Recent movements</h2>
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
            <div className="min-w-0 overflow-hidden rounded-lg border">
              <Table className="bg-card [&_thead]:bg-muted/50 tabular-nums min-w-full [&_td]:max-w-72">
                <TableCaption className="sr-only">Latest 50 shed transfers</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Date</TableHead>
                    <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Source</TableHead>
                    <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Destination</TableHead>
                    <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Birds</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.data.movements.map((row) => (
                    <TableRow key={row.id}>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="row">
                        <time dateTime={row.movementDate}>
                          {row.movementDate}
                        </time>
                      </TableHead>
                      <TableCell className="px-3 whitespace-normal wrap-anywhere">{shedLabel(row.sourceShedId)}</TableCell>
                      <TableCell className="px-3 whitespace-normal wrap-anywhere">{shedLabel(row.destinationShedId)}</TableCell>
                      <TableCell className="px-3 whitespace-normal wrap-anywhere">{row.birdCount.toLocaleString('en-IN')}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <EmptyRecords >No movements recorded yet.</EmptyRecords>
          ))}
      </AdminPanel>
    </div>
  );
}
