'use client';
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

import { useRef, useState, type FormEvent } from 'react';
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
  sourceShed,
  returnTo,
}: {
  flockId: string;
  countsResult: AdminRead<FlockLiveCounts>;
  shedsResult: AdminRead<FarmSetupRecord[]>;

  canRecord: boolean;
  sourceShed?: FarmSetupRecord;
  returnTo?: string;
}) {
  const path = returnTo ?? `/flocks/${flockId}/mortality`;
  const counts = useAdminData(countsResult, path);
  const sheds = useAdminData(shedsResult, path);
  const [shedId, setShedId] = useState(sourceShed?.id ?? '');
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
    return <AdminForbiddenState permission="flocks.read" />;
  if (counts.terminalStatus === 'redirecting')
    return <AdminLoadingState title="Returning to sign in" redirecting />;

  return (
    <div className="grid min-w-0 gap-4">
      {saved && (
        <FormFeedback tone="success" role="status">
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
      {counts.data && !sourceShed && (
        <AdminPanel
          aria-labelledby="flock-counts-heading"
          aria-busy={counts.loading}
        >
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
            <h2
              className="text-lg font-semibold tracking-tight"
              id="flock-counts-heading"
            >
              Live bird counts
            </h2>
          </div>
          {sheds.error && sheds.terminalStatus === null && (
            <AdminErrorState
              title="Could not load shed names"
              message="Showing shed IDs."
              onRetry={sheds.reload}
            />
          )}
          <div className="min-w-0 overflow-hidden rounded-lg border">
            <AdminTable className="tabular-nums">
              <TableCaption className="sr-only">
                Original placements and current bird counts by shed
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Shed</TableHead>
                  <TableHead scope="col">Initially placed</TableHead>
                  <TableHead scope="col">Live birds</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {placements.map(
                  ({ shedId: id, initialBirdCount, liveBirdCount }) => (
                    <TableRow key={id}>
                      <TableHead scope="row">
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
                      <TableCell>
                        {initialBirdCount.toLocaleString('en-IN')}
                      </TableCell>
                      <TableCell>
                        {liveBirdCount.toLocaleString('en-IN')}
                      </TableCell>
                    </TableRow>
                  ),
                )}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableHead scope="row">Total</TableHead>
                  <TableCell>{total(placements, 'initialBirdCount')}</TableCell>
                  <TableCell>{total(placements, 'liveBirdCount')}</TableCell>
                </TableRow>
              </TableFooter>
            </AdminTable>
          </div>
        </AdminPanel>
      )}

      {sourceShed && counts.data && !selected?.liveBirdCount && (
        <p className="text-sm text-muted-foreground">
          No live birds remain in this shed for this flock.
        </p>
      )}
      {canRecord &&
        counts.data &&
        (!sourceShed || Boolean(selected?.liveBirdCount)) && (
          <AdminPanel aria-labelledby="mortality-form-heading">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-3 [&_p]:text-sm [&_p]:text-muted-foreground">
              <h2
                className="text-lg font-semibold tracking-tight"
                id="mortality-form-heading"
              >
                Record mortality
              </h2>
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
                <FormFeedback tone="error" role="alert">
                  {saveError}
                </FormFeedback>
              )}
              <FormSection disabled={pending || counts.loading}>
                <legend className="sr-only">Mortality details</legend>
                <FormFields>
                  <FormField>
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
                      max={sourceShed ? selected?.liveBirdCount : 2147483647}
                      step={1}
                      required
                    />
                  </FormField>
                  <FormField>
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
                <Button type="submit" disabled={pending || counts.loading}>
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
