'use client';
import { currentFarmDate } from '@/lib/server/report-date';
import Link from 'next/link';
import { AdminTable } from '@/components/admin/admin-table';
import {
  FormField,
  FormFields,
  FormSection,
} from '@/components/admin/form-layout';
import type { AdminRead } from '@/lib/server/admin-read';
import type { FarmSetupRecord } from '@poultry/validation';
import { FormFeedback } from '@/components/admin/form-feedback';
import { AdminPanel } from '@/components/admin/admin-panel';
import {
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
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
  countsResult,
  shedsResult,
  canRecord,
  stageSummary,
  mortalityHistory,
  sourceShed,
  returnTo,
}: {
  flockId: string;
  countsResult: AdminRead<FlockLiveCounts>;
  shedsResult: AdminRead<FarmSetupRecord[]>;

  canRecord: boolean;
  stageSummary?: ReactNode;
  mortalityHistory?: ReactNode;
  sourceShed?: FarmSetupRecord;
  returnTo?: string;
}) {
  const path = returnTo ?? `/flocks/${flockId}/mortality`;
  const counts = useAdminData(countsResult, path);
  const sheds = useAdminData(shedsResult, path);
  const [loss, setLoss] = useState(0);
  const [shedId, setShedId] = useState(sourceShed?.id ?? '');
  const [pending, setPending] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const attempt = useRef<{ payload: string; id: string } | null>(null);

  const names = new Map(sheds.data?.map(({ id, name }) => [id, name]));
  const placements = counts.data?.placements ?? [];
  const twoColumns = Boolean(stageSummary && canRecord && counts.data);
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
      setLoss(0);
      setShedId(sourceShed?.id ?? '');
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
    return (
      <>
        <AdminForbiddenState permission="flocks.read" />
        {mortalityHistory}
      </>
    );
  if (counts.terminalStatus === 'redirecting')
    return <AdminLoadingState title="Returning to sign in" redirecting />;

  return (
    <div className="@container grid min-w-0 gap-4">
      {stageSummary && (
        <section
          aria-label="Flock summary"
          className="grid min-w-0 overflow-hidden rounded-xl border bg-card @min-[48rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,2fr)]"
        >
          {stageSummary}
          <dl
            className="grid min-w-0 grid-cols-3 divide-x border-t bg-muted/25 @min-[48rem]:border-t-0 @min-[48rem]:border-l"
            aria-busy={counts.loading}
          >
            <CountMetric
              label="Live birds"
              value={counts.data ? total(placements, 'liveBirdCount') : '—'}
            />
            <CountMetric
              label="Initially placed"
              value={counts.data ? total(placements, 'initialBirdCount') : '—'}
            />
            <CountMetric
              label="Occupied sheds"
              value={
                counts.data
                  ? placements
                      .filter(({ liveBirdCount }) => liveBirdCount > 0)
                      .length.toLocaleString('en-IN')
                  : '—'
              }
            />
          </dl>
        </section>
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
      <div
        className={cn(
          'grid min-w-0 items-start gap-4',
          twoColumns &&
            '@min-[48rem]:grid-cols-[minmax(0,1.65fr)_minmax(20rem,1fr)]',
        )}
      >
        {counts.data && !sourceShed && (
          <AdminPanel
            className={
              twoColumns
                ? '@min-[48rem]:col-start-1 @min-[48rem]:row-start-1'
                : undefined
            }
            aria-labelledby="flock-counts-heading"
            aria-busy={counts.loading}
          >
            <h2
              className="text-lg font-semibold tracking-tight"
              id="flock-counts-heading"
            >
              Birds by shed
            </h2>
            {sheds.error && sheds.terminalStatus === null && (
              <AdminErrorState
                title="Could not load shed names"
                message="Showing shed IDs."
                onRetry={sheds.reload}
              />
            )}
            <div className="min-w-0 overflow-hidden rounded-lg border">
              <AdminTable className="table-fixed tabular-nums">
                <TableCaption className="sr-only">
                  Original placements and current bird counts by shed
                </TableCaption>
                <colgroup>
                  <col className="w-[48%]" />
                  <col className="w-[28%]" />
                  <col className="w-[24%]" />
                </colgroup>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Shed</TableHead>
                    <TableHead scope="col" className="text-right">
                      Initially placed
                    </TableHead>
                    <TableHead scope="col" className="text-right">
                      Live birds
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {placements.map(
                    ({ shedId: id, initialBirdCount, liveBirdCount }) => (
                      <TableRow key={id}>
                        <TableHead scope="row" className="wrap-anywhere">
                          {names.has(id) ? (
                            <Link
                              href={`/sheds/${id}`}
                              className="text-primary hover:underline"
                            >
                              {title(id)}
                            </Link>
                          ) : (
                            title(id)
                          )}
                        </TableHead>
                        <TableCell className="text-right">
                          {initialBirdCount.toLocaleString('en-IN')}
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {liveBirdCount.toLocaleString('en-IN')}
                        </TableCell>
                      </TableRow>
                    ),
                  )}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableHead scope="row">Total</TableHead>
                    <TableCell className="text-right">
                      {total(placements, 'initialBirdCount')}
                    </TableCell>
                    <TableCell className="text-right">
                      {total(placements, 'liveBirdCount')}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </AdminTable>
            </div>
          </AdminPanel>
        )}

        {sourceShed && saved && !selected?.liveBirdCount && (
          <FormFeedback tone="success" role="status">
            Mortality recorded.
          </FormFeedback>
        )}
        {sourceShed && counts.data && !selected?.liveBirdCount && (
          <p className="text-sm text-muted-foreground">
            No live birds remain in this shed for this flock.
          </p>
        )}
        {canRecord &&
          counts.data &&
          (!sourceShed || Boolean(selected?.liveBirdCount)) && (
            <AdminPanel
              aria-labelledby="mortality-form-heading"
              className={cn(
                '@container/mortality',
                twoColumns &&
                  '@min-[48rem]:col-start-2 @min-[48rem]:row-start-1 @min-[48rem]:row-span-2',
              )}
            >
              <h2
                className="text-lg font-semibold tracking-tight"
                id="mortality-form-heading"
              >
                Record mortality
              </h2>
              <form
                className="grid min-w-0 gap-4"
                method="post"
                onSubmit={record}
                onChange={() => {
                  setSaveError(null);
                  setSaved(false);
                }}
              >
                {saved && (
                  <FormFeedback tone="success" role="status">
                    Mortality recorded.
                  </FormFeedback>
                )}
                {saveError && (
                  <FormFeedback tone="error" role="alert">
                    {saveError}
                  </FormFeedback>
                )}
                <FormSection disabled={pending || counts.loading}>
                  <legend className="sr-only">Mortality details</legend>
                  <FormFields
                    className={
                      stageSummary
                        ? 'grid-cols-1 @min-[18rem]/mortality:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]'
                        : undefined
                    }
                  >
                    <FormField
                      className={stageSummary ? 'col-span-full' : undefined}
                    >
                      <Label htmlFor="mortality-shed">Shed</Label>
                      {sourceShed ? (
                        <Input
                          id="mortality-shed"
                          value={sourceShed.name}
                          readOnly
                        />
                      ) : (
                        <FormSelect
                          id="mortality-shed"
                          required
                          value={shedId}
                          onValueChange={setShedId}
                          aria-describedby={
                            selected ? 'mortality-available' : undefined
                          }
                          placeholder="Choose a shed"
                        >
                          {placements.map(({ shedId: id }) => (
                            <SelectItem key={id} value={id}>
                              {title(id)}
                            </SelectItem>
                          ))}
                        </FormSelect>
                      )}
                      {selected && (
                        <p
                          id="mortality-available"
                          className="text-sm font-normal text-muted-foreground"
                        >
                          {selected.liveBirdCount.toLocaleString('en-IN')} live
                          birds in this shed
                        </p>
                      )}
                    </FormField>
                    <FormField>
                      <Label htmlFor="mortality-date">Recorded date</Label>
                      <DatePicker
                        id="mortality-date"
                        name="recordedDate"
                        defaultValue={currentFarmDate()}
                        required
                      />
                    </FormField>
                    <FormField>
                      <Label htmlFor="mortality-count">Birds lost</Label>
                      <Input
                        id="mortality-count"
                        name="birdCount"
                        type="number"
                        min={1}
                        max={selected?.liveBirdCount}
                        onChange={(e) => setLoss(+e.target.value)}
                        step={1}
                        required
                      />
                    </FormField>
                    <FormField
                      className={stageSummary ? 'col-span-full' : undefined}
                    >
                      <Label htmlFor="mortality-remarks">
                        Remarks (optional)
                      </Label>
                      <Textarea
                        id="mortality-remarks"
                        name="remarks"
                        maxLength={500}
                        rows={2}
                      />
                    </FormField>
                  </FormFields>
                </FormSection>
                <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                  {selected && (
                    <p
                      className="rounded-lg bg-muted p-3 text-sm"
                      role="status"
                    >
                      {loss > selected.liveBirdCount
                        ? 'Loss exceeds birds in this shed.'
                        : 'Live birds in this shed · ' +
                          selected.liveBirdCount +
                          ' → ' +
                          (selected.liveBirdCount - loss)}
                    </p>
                  )}
                  <Button type="submit" disabled={pending || counts.loading}>
                    {pending ? 'Saving…' : 'Record mortality'}
                  </Button>
                </div>
              </form>
            </AdminPanel>
          )}
        {mortalityHistory && (
          <div
            className={
              twoColumns
                ? '@min-[48rem]:col-start-1 @min-[48rem]:row-start-2'
                : undefined
            }
          >
            {mortalityHistory}
          </div>
        )}
      </div>
    </div>
  );
}

function CountMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid min-w-0 content-start gap-1 px-2 py-3 sm:px-4 sm:py-4">
      <dt className="text-xs font-medium text-muted-foreground sm:text-sm">
        {label}
      </dt>
      <dd className="text-xl font-semibold break-words tabular-nums sm:text-2xl">
        {value}
      </dd>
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
