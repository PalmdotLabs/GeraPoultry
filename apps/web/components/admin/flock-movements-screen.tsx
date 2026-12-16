'use client';
import { currentFarmDate } from '@/lib/server/report-date';
import { AdminTable } from '@/components/admin/admin-table';
import {
  FormField,
  FormFields,
  FormSection,
} from '@/components/admin/form-layout';
import type { AdminRead } from '@/lib/server/admin-read';
import type {
  FarmSetupRecord,
  FlockMovementList,
  FlockLiveCounts,
} from '@poultry/validation';
import { FormFeedback } from '@/components/admin/form-feedback';
import { AdminPanel } from '@/components/admin/admin-panel';
import { EmptyRecords } from '@/components/admin/empty-records';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { useRef, useState, type FormEvent } from 'react';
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
  historyResult,
  countsResult,
  shedsResult,
  canReadSetup,
  canMove,
  sourceShed,
  returnTo,
}: {
  flockId: string;
  historyResult?: AdminRead<FlockMovementList>;
  countsResult: AdminRead<FlockLiveCounts | null>;
  shedsResult: AdminRead<FarmSetupRecord[]>;

  canReadSetup: boolean;
  canMove: boolean;
  sourceShed?: FarmSetupRecord;
  returnTo?: string;
}) {
  const path = returnTo ?? `/flocks/${flockId}/movements`;
  const history = useAdminData<FlockMovementList | null>(
    historyResult ?? { data: null, error: null, forbidden: false },
    path,
  );
  const counts = useAdminData(countsResult, path);
  const sheds = useAdminData(shedsResult, path);
  const [dest, setDest] = useState('');
  const [moving, setMoving] = useState(0);
  const [sourceId, setSourceId] = useState(sourceShed?.id ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const attempt = useRef<{ payload: string; id: string } | null>(null);

  const shedNames = new Map(sheds.data?.map(({ id, name }) => [id, name]));
  const shedLabel = (id: string) => shedNames.get(id) ?? id;
  const sources =
    counts.data?.placements.filter(
      ({ shedId, liveBirdCount }) =>
        liveBirdCount > 0 && (!sourceShed || sourceShed.id === shedId),
    ) ?? [];
  const from = sources.find((s) => s.shedId === sourceId)?.liveBirdCount;
  const to =
    counts.data?.placements.find((s) => s.shedId === dest)?.liveBirdCount ?? 0;
  const ready = counts.data && sheds.data && !counts.loading && !sheds.loading;

  async function move(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !ready) return;
    setSaved(false);
    setError(null);
    const form = event.currentTarget;
    const fields = new FormData(form);
    const input = recordFlockMovementRequestSchema.safeParse({
      sourceShedId: sourceShed?.id ?? fields.get('sourceShedId'),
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
      setDest('');
      setMoving(0);
      setSourceId(sourceShed?.id ?? '');
      setSaved(true);
      counts.reload();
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
        <FormFeedback tone="error" role="alert">
          Recording a move requires shed setup read access.
        </FormFeedback>
      )}
      {canMove && canReadSetup && (
        <AdminPanel aria-labelledby="move-birds-heading">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="move-birds-heading"
            >
              Move birds
            </h2>
          </div>
          {saved && (
            <FormFeedback tone="success" role="status">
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
            <EmptyRecords>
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
                  <FormFeedback tone="error" role="alert">
                    {error}
                  </FormFeedback>
                )}
                <FormSection disabled={pending || !ready}>
                  <legend className="sr-only">Movement details</legend>
                  <FormFields>
                    <FormField>
                      <Label htmlFor="move-source">Source shed</Label>
                      {sourceShed ? (
                        <Input
                          id="move-source"
                          value={`${sourceShed.name} · ${sources[0]?.liveBirdCount ?? 0} live`}
                          readOnly
                        />
                      ) : (
                        <FormSelect
                          id="move-source"
                          name="sourceShedId"
                          value={sourceId}
                          required
                          onValueChange={(v) => {
                            setSourceId(v);
                            setDest('');
                          }}
                          placeholder="Choose a source"
                        >
                          {sources.map(({ shedId, liveBirdCount }) => (
                            <SelectItem key={shedId} value={shedId}>
                              {shedLabel(shedId)} · {liveBirdCount} live
                            </SelectItem>
                          ))}
                        </FormSelect>
                      )}
                    </FormField>
                    <FormField>
                      <Label htmlFor="move-destination">Destination shed</Label>
                      <FormSelect
                        id="move-destination"
                        name="destinationShedId"
                        value={dest}
                        onValueChange={setDest}
                        required
                        placeholder="Choose a destination"
                      >
                        {sheds.data.map(({ id, name }) => (
                          <SelectItem
                            key={id}
                            value={id}
                            disabled={id === sourceId}
                          >
                            {name}
                          </SelectItem>
                        ))}
                      </FormSelect>
                    </FormField>
                    <FormField>
                      <Label htmlFor="move-date">Movement date</Label>
                      <DatePicker
                        id="move-date"
                        name="movementDate"
                        defaultValue={currentFarmDate()}
                        required
                      />
                    </FormField>
                    <FormField>
                      <Label htmlFor="move-count">Birds to move</Label>
                      <Input
                        id="move-count"
                        name="birdCount"
                        type="number"
                        min={1}
                        max={from}
                        onChange={(e) => setMoving(+e.target.value)}
                        step={1}
                        required
                      />
                    </FormField>
                    {from !== undefined && dest && (
                      <p
                        className="col-span-full rounded-xl bg-muted p-3 text-sm"
                        role="status"
                      >
                        {moving > from
                          ? 'Only ' + from + ' birds available.'
                          : shedLabel(sourceId) +
                            ' · ' +
                            from +
                            ' → ' +
                            (from - moving) +
                            ' birds. ' +
                            shedLabel(dest) +
                            ' · ' +
                            to +
                            ' → ' +
                            (to + moving) +
                            ' birds.'}
                      </p>
                    )}
                  </FormFields>
                </FormSection>
                <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                  <Button type="submit" disabled={pending || !ready}>
                    {pending ? 'Moving…' : 'Record movement'}
                  </Button>
                </div>
              </form>
            )
          )}
        </AdminPanel>
      )}
      {historyResult && (
        <AdminPanel
          aria-labelledby="movement-history-heading"
          aria-busy={history.loading}
        >
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="movement-history-heading"
            >
              Recent movements
            </h2>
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
                <AdminTable className="tabular-nums">
                  <TableCaption className="sr-only">
                    Latest 50 shed transfers
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Date</TableHead>
                      <TableHead scope="col">Source</TableHead>
                      <TableHead scope="col">Destination</TableHead>
                      <TableHead scope="col">Birds</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.data.movements.map((row) => (
                      <TableRow key={row.id}>
                        <TableHead scope="row">
                          <time dateTime={row.movementDate}>
                            {row.movementDate}
                          </time>
                        </TableHead>
                        <TableCell>{shedLabel(row.sourceShedId)}</TableCell>
                        <TableCell>
                          {shedLabel(row.destinationShedId)}
                        </TableCell>
                        <TableCell>
                          {row.birdCount.toLocaleString('en-IN')}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </AdminTable>
              </div>
            ) : (
              <EmptyRecords>No movements recorded yet.</EmptyRecords>
            ))}
        </AdminPanel>
      )}
    </div>
  );
}
