'use client';
import { FormFeedback } from '@/components/admin/form-feedback';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

import { useCallback, useRef, useState, type FormEvent } from 'react';
import { ApiClientError } from '@poultry/api-client';
import {
  recordFlockMortalityRequestSchema,
  type FlockLiveCounts,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import {
  AdminErrorState,
  AdminForbiddenState,
  AdminLoadingState,
} from './admin-states';
import { useAdminData } from './use-admin-data';

type Placement = FlockLiveCounts['placements'][number];

export function FlockMortalityScreen({
  flockId,
  canRecord,
  canReadSetup,
}: {
  flockId: string;
  canRecord: boolean;
  canReadSetup: boolean;
}) {
  const path = `/flocks/${flockId}/mortality`;
  const loadCounts = useCallback(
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
  const counts = useAdminData(loadCounts, path);
  const sheds = useAdminData(loadSheds, path);
  const [shedId, setShedId] = useState('');
  const [pending, setPending] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const attempt = useRef<{ payload: string; id: string } | null>(null);

  const names = new Map(sheds.data?.map(({ id, name }) => [id, name]));
  const placements = counts.data?.placements ?? [];
  const selected = placements.find((placement) => placement.shedId === shedId);
  const title = (id: string) => names.get(id) ?? id;

  async function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || counts.loading || !selected) return;
    setSaveError(null);
    setSaved(false);

    const form = event.currentTarget;
    const fields = new FormData(form);
    const input = recordFlockMortalityRequestSchema.safeParse({
      shedId: selected.shedId,
      recordedDate: fields.get('recordedDate'),
      birdCount: Number(fields.get('birdCount')),
      remarks: fields.get('remarks'),
      submissionId: attempt.current?.id ?? crypto.randomUUID(),
    });
    if (!input.success) {
      setSaveError('Check the date, bird count, and remarks.');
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
      await adminApi.recordFlockMortality(flockId, {
        ...details,
        submissionId: id,
      });
      attempt.current = null;
      form.reset();
      setShedId('');
      setSaved(true);
      counts.reload();
    } catch (caught) {
      if (
        caught instanceof ApiClientError &&
        (caught.status === null ||
          caught.status >= 500 ||
          caught.code === 'INVALID_RESPONSE')
      ) {
        setSaveError(
          'Could not confirm the save. Retry with the same details.',
        );
      } else {
        setSaveError(
          counts.handleError(caught, 'Could not record mortality. Try again.', {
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

  if (counts.terminalStatus === 'forbidden')
    return <AdminForbiddenState permission="flocks.read" />;
  if (counts.terminalStatus === 'redirecting')
    return <AdminLoadingState title="Returning to sign in" redirecting />;

  return (
    <div className="grid min-w-0 gap-4">
      {saved && (
        <FormFeedback tone="success"  role="status">
          Mortality recorded.
        </FormFeedback>
      )}
      {counts.loading && !counts.data && (
        <AdminLoadingState title="Loading live bird counts" />
      )}
      {counts.error && (
        <AdminErrorState
          title="Could not load bird counts"
          message={counts.error}
          onRetry={counts.reload}
        />
      )}
      {counts.data && (
        <AdminPanel
          
          aria-labelledby="flock-counts-heading"
          aria-busy={counts.loading}
        >
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
            <h2 className="text-lg font-semibold tracking-tight" id="flock-counts-heading">Live bird counts</h2>
          </div>
          {sheds.error && sheds.terminalStatus === null && (
            <AdminErrorState
              title="Could not load shed names"
              message="Showing shed IDs."
              onRetry={sheds.reload}
            />
          )}
          <div className="min-w-0 overflow-hidden rounded-lg border">
            <Table className="bg-card [&_thead]:bg-muted/50 tabular-nums min-w-full [&_td]:max-w-72">
              <TableCaption className="sr-only">
                Original placements and current bird counts by shed
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Shed</TableHead>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Initially placed</TableHead>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="col">Live birds</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {placements.map(
                  ({ shedId: id, initialBirdCount, liveBirdCount }) => (
                    <TableRow key={id}>
                      <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="row">{title(id)}</TableHead>
                      <TableCell className="px-3 whitespace-normal wrap-anywhere">{initialBirdCount.toLocaleString('en-IN')}</TableCell>
                      <TableCell className="px-3 whitespace-normal wrap-anywhere">{liveBirdCount.toLocaleString('en-IN')}</TableCell>
                    </TableRow>
                  ),
                )}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableHead className="px-3 whitespace-normal wrap-anywhere" scope="row">Total</TableHead>
                  <TableCell className="px-3 whitespace-normal wrap-anywhere">{total(placements, 'initialBirdCount')}</TableCell>
                  <TableCell className="px-3 whitespace-normal wrap-anywhere">{total(placements, 'liveBirdCount')}</TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>
        </AdminPanel>
      )}

      {canRecord && counts.data && (
        <AdminPanel
          
          aria-labelledby="mortality-form-heading"
        >
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
            <h2 className="text-lg font-semibold tracking-tight" id="mortality-form-heading">Record mortality</h2>
          </div>
          <form
            className="grid min-w-0 gap-4"
            method="post"
            onSubmit={record}
            onChange={() => {
              setSaveError(null);
              setSaved(false);
            }}
          >
            {saveError && (
              <FormFeedback tone="error"  role="alert">
                {saveError}
              </FormFeedback>
            )}
            <fieldset
              className="m-0 grid min-w-0 gap-4 p-0 [&>legend]:mb-2 [&>legend]:text-sm [&>legend]:font-semibold"
              disabled={pending || counts.loading}
            >
              <legend className="sr-only">Mortality details</legend>
              <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] items-start gap-4">
                <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                  <Label htmlFor="mortality-shed">Shed</Label>
                  <NativeSelect
                    id="mortality-shed"
                    required
                    value={shedId}
                    onChange={(event) => setShedId(event.target.value)}
                    aria-describedby={
                      selected ? 'mortality-available' : undefined
                    }
                  >
                    <NativeSelectOption value="" disabled>
                      Choose a shed
                    </NativeSelectOption>
                    {placements.map(({ shedId: id }) => (
                      <NativeSelectOption key={id} value={id}>
                        {title(id)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {selected && (
                    <p id="mortality-available" className="text-sm font-normal text-muted-foreground">
                      {selected.liveBirdCount.toLocaleString('en-IN')} live
                      birds in this shed
                    </p>
                  )}
                </div>
                <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                  <Label htmlFor="mortality-date">Recorded date</Label>
                  <Input
                    id="mortality-date"
                    name="recordedDate"
                    type="date"
                    required
                  />
                </div>
                <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                  <Label htmlFor="mortality-count">Birds lost</Label>
                  <Input
                    id="mortality-count"
                    name="birdCount"
                    type="number"
                    min={1}
                    max={2147483647}
                    step={1}
                    required
                  />
                </div>
                <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
                  <Label htmlFor="mortality-remarks">Remarks (optional)</Label>
                  <Textarea
                    id="mortality-remarks"
                    name="remarks"
                    maxLength={500}
                    rows={2}
                  />
                </div>
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center gap-3 border-t pt-4">
              <Button
                
                type="submit"
                disabled={pending || counts.loading}
              >
                {pending ? 'Saving…' : 'Record mortality'}
              </Button>
            </div>
          </form>
        </AdminPanel>
      )}
    </div>
  );
}

function total(
  placements: Placement[],
  field: 'initialBirdCount' | 'liveBirdCount',
) {
  return placements
    .reduce((count, placement) => count + placement[field], 0)
    .toLocaleString('en-IN');
}
