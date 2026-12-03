'use client';
import { SetupRequired } from './workspace-actions';
import {
  FormField,
  FormFields,
  FormSection,
} from '@/components/admin/form-layout';
import type { AdminRead } from '@/lib/server/admin-read';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Button } from '@/components/ui/button';
import { FormFeedback } from '@/components/admin/form-feedback';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';

import { Suspense, use, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ApiClientError } from '@poultry/api-client';
import {
  countCollectedEggs,
  eggsPerTray,
  recordEggCollectionRequestSchema,
  type FarmSetupRecord,
  type FlockList,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import {
  AdminErrorState,
  AdminForbiddenState,
  AdminLoadingState,
} from './admin-states';
import { useAdminApiErrors, useAdminData } from './use-admin-data';

const path = '/egg-collections/new';
type CollectionFlock = Pick<FlockList['flocks'][number], 'id' | 'batchCode'> & {
  placements: { shedId: string }[];
};
const qualities = {
  good: 'Good eggs',
  cracked: 'Cracked or broken eggs',
  dirty: 'Dirty or stained eggs',
} as const;
const qualityKeys = ['good', 'cracked', 'dirty'] as const;
type Quality = (typeof qualityKeys)[number];
type DraftQuantity = { trays: string; looseEggs: string };
const emptyQuantities: Record<Quality, DraftQuantity> = {
  good: { trays: '', looseEggs: '' },
  cracked: { trays: '', looseEggs: '' },
  dirty: { trays: '', looseEggs: '' },
};

function countInput({ trays, looseEggs }: DraftQuantity) {
  return { trays: Number(trays), looseEggs: Number(looseEggs) };
}

export function EggCollectionForm({
  setupResult,
  flockResult,
  canManageSetup,
  fixedShed,
  returnTo = path,
}: {
  setupResult: AdminRead<[FarmSetupRecord[], FarmSetupRecord[]]>;
  flockResult: Promise<AdminRead<CollectionFlock[]>>;
  canManageSetup: boolean;
  fixedShed?: FarmSetupRecord;
  returnTo?: string;
}) {
  const setup = useAdminData(setupResult, returnTo);

  if (setup.terminalStatus === 'forbidden')
    return <AdminForbiddenState permission="farm.setup.read" />;
  if (setup.loading)
    return <AdminLoadingState title="Loading sheds and egg grades" />;
  if (setup.error || !setup.data) {
    return (
      <AdminErrorState
        title="Could not load farm setup"
        message={setup.error ?? 'Try loading sheds and grades again.'}
        onRetry={setup.reload}
      />
    );
  }
  const [sheds, grades] = setup.data;
  if (!sheds.length || !grades.length) {
    return (
      <SetupRequired
        canManage={canManageSetup}
        links={[
          ...(!sheds.length
            ? [{ href: '/farm-setup/sheds', label: 'Manage sheds' }]
            : []),
          ...(!grades.length
            ? [{ href: '/farm-setup/egg-grades', label: 'Manage egg grades' }]
            : []),
        ]}
      >
        Add a shed and an egg grade before recording a collection.
      </SetupRequired>
    );
  }

  return (
    <EggCollectionFields
      sheds={sheds}
      grades={grades}
      flockResult={flockResult}
      fixedShed={fixedShed}
      returnTo={returnTo}
    />
  );
}

function FlockChoice({
  result,
  shedId,
  flockId,
  onChange,
  returnTo,
}: {
  result: Promise<AdminRead<CollectionFlock[]>>;
  shedId: string;
  flockId: string;
  onChange: (id: string) => void;
  returnTo: string;
}) {
  const flocks = useAdminData(use(result), returnTo);
  if (flocks.loading)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Loading flocks…
      </p>
    );
  if (flocks.error && !flocks.terminalStatus) {
    return (
      <AdminErrorState
        title="Could not load flocks"
        message="You can still record the collection against a shed."
        onRetry={flocks.reload}
      />
    );
  }
  const choices =
    flocks.data?.filter((flock) =>
      flock.placements.some((placement) => placement.shedId === shedId),
    ) ?? [];
  if (!choices.length) return null;

  return (
    <FormField>
      <Label htmlFor="egg-flock">Flock (optional)</Label>
      <FormSelect
        id="egg-flock"
        value={flockId}
        onValueChange={onChange}
        allowEmpty
        placeholder="Record against shed"
      >
        {choices.map(({ id, batchCode }) => (
          <SelectItem key={id} value={id}>
            {batchCode}
          </SelectItem>
        ))}
      </FormSelect>
    </FormField>
  );
}

function EggCollectionFields({
  sheds,
  grades,
  flockResult,
  fixedShed,
  returnTo,
}: {
  sheds: FarmSetupRecord[];
  grades: FarmSetupRecord[];
  fixedShed?: FarmSetupRecord;
  returnTo: string;
  flockResult: Promise<AdminRead<CollectionFlock[]>>;
}) {
  const [shedId, setShedId] = useState(fixedShed?.id ?? '');
  const [flockId, setFlockId] = useState('');
  const [quantities, setQuantities] = useState(emptyQuantities);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<{ payload: string; id: string } | null>(null);
  const { handleError, terminalStatus } = useAdminApiErrors(returnTo);
  const total = qualityKeys.reduce(
    (sum, quality) => sum + countCollectedEggs(countInput(quantities[quality])),
    0,
  );

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setSaved(false);
    const form = event.currentTarget;
    const fields = new FormData(form);
    const input = recordEggCollectionRequestSchema.safeParse({
      collectionDate: fields.get('collectionDate'),
      shedId,
      gradeId: fields.get('gradeId'),
      flockId: flockId || null,
      shift: fields.get('shift'),
      good: countInput(quantities.good),
      cracked: countInput(quantities.cracked),
      dirty: countInput(quantities.dirty),
      submissionId: attempt.current?.id ?? crypto.randomUUID(),
    });
    if (!input.success) {
      setError(
        'Check the date, shift, and egg counts. Enter whole, non-negative quantities.',
      );
      return;
    }

    const { submissionId, good, cracked, dirty, ...details } = input.data;
    const payload = JSON.stringify([
      details,
      countCollectedEggs(good),
      countCollectedEggs(cracked),
      countCollectedEggs(dirty),
    ]);
    const id =
      attempt.current && attempt.current.payload !== payload
        ? crypto.randomUUID()
        : submissionId;
    attempt.current = { payload, id };
    setPending(true);
    try {
      await adminApi.recordEggCollection({
        ...details,
        good,
        cracked,
        dirty,
        submissionId: id,
      });
      attempt.current = null;
      form.reset();
      setShedId(fixedShed?.id ?? '');
      setFlockId('');
      setQuantities(emptyQuantities);
      setSaved(true);
    } catch (caught) {
      if (
        caught instanceof ApiClientError &&
        (caught.status === null ||
          caught.status >= 500 ||
          caught.code === 'INVALID_RESPONSE')
      ) {
        setError('Could not confirm the save. Retry with the same details.');
      } else {
        setError(
          handleError(caught, 'Could not record the collection. Try again.', {
            source: 'mutation',
          }),
        );
      }
    } finally {
      setPending(false);
    }
  }

  if (terminalStatus === 'redirecting')
    return <AdminLoadingState title="Returning to sign in" redirecting />;
  return (
    <AdminPanel>
      {saved && (
        <FormFeedback tone="success" role="status">
          Egg collection recorded.{' '}
          <Link href="/egg-collections">View collections</Link>
        </FormFeedback>
      )}
      <form
        className="grid min-w-0 gap-4"
        method="post"
        onSubmit={save}
        onChange={() => {
          setError(null);
          setSaved(false);
        }}
      >
        {error && (
          <FormFeedback tone="error" role="alert">
            {error}
          </FormFeedback>
        )}
        <FormSection disabled={pending}>
          <legend>Collection details</legend>
          <FormFields>
            <FormField>
              <Label htmlFor="egg-date">Collection date</Label>
              <DatePicker id="egg-date" name="collectionDate" required />
            </FormField>
            <FormField>
              <Label htmlFor="egg-shift">Shift</Label>
              <Input
                id="egg-shift"
                name="shift"
                required
                maxLength={80}
                autoComplete="off"
              />
            </FormField>
            <FormField>
              <Label htmlFor="egg-shed">Shed</Label>
              {fixedShed ? (
                <Input id="egg-shed" value={fixedShed.name} readOnly />
              ) : (
                <FormSelect
                  id="egg-shed"
                  required
                  value={shedId}
                  onValueChange={(value) => {
                    setShedId(value);
                    setFlockId('');
                  }}
                  placeholder="Choose a shed"
                >
                  {sheds.map(({ id, name }) => (
                    <SelectItem key={id} value={id}>
                      {name}
                    </SelectItem>
                  ))}
                </FormSelect>
              )}
            </FormField>
            <FormField>
              <Label htmlFor="egg-grade">Egg grade</Label>
              <FormSelect
                id="egg-grade"
                name="gradeId"
                required
                defaultValue=""
                placeholder="Choose a grade"
              >
                {grades.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </FormSelect>
            </FormField>
            <Suspense
              fallback={
                <p role="status" className="text-sm text-muted-foreground">
                  Loading flocks…
                </p>
              }
            >
              <FlockChoice
                result={flockResult}
                shedId={shedId}
                returnTo={returnTo}
                flockId={flockId}
                onChange={setFlockId}
              />
            </Suspense>
          </FormFields>
        </FormSection>
        <FormSection disabled={pending} aria-describedby="egg-tray-size">
          <legend>Egg counts</legend>
          <p
            id="egg-tray-size"
            className="text-sm font-normal text-muted-foreground"
          >
            One tray holds {eggsPerTray} eggs. Blank counts are recorded as
            zero.
          </p>
          {qualityKeys.map((quality) => (
            <FormSection
              data-tone={
                quality === 'cracked'
                  ? 'clay'
                  : quality === 'dirty'
                    ? 'gold'
                    : undefined
              }
              className="rounded-xl border bg-[var(--tone-wash,var(--sage))]/50 p-3 sm:p-4 [&>legend]:px-1"
              key={quality}
            >
              <legend>{qualities[quality]}</legend>
              <FormFields className="grid-cols-2">
                {(['trays', 'looseEggs'] as const).map((key) => {
                  const id = `egg-${quality}-${key}`;
                  const label = key === 'trays' ? 'Trays' : 'Loose eggs';
                  return (
                    <FormField key={key}>
                      <Label htmlFor={id}>
                        {label}
                        <span className="sr-only">
                          {' '}
                          for {qualities[quality].toLowerCase()}
                        </span>
                      </Label>
                      <Input
                        id={id}
                        type="number"
                        min={0}
                        step={1}
                        value={quantities[quality][key]}
                        onChange={(event) => {
                          const value = event.target.value;
                          setQuantities((current) => ({
                            ...current,
                            [quality]: { ...current[quality], [key]: value },
                          }));
                        }}
                      />
                    </FormField>
                  );
                })}
              </FormFields>
            </FormSection>
          ))}
          <p
            className="metric-tile w-fit text-lg font-semibold tabular-nums"
            role="status"
          >
            {total.toLocaleString('en-IN')} total eggs
          </p>
        </FormSection>
        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Record collection'}
          </Button>
        </div>
      </form>
    </AdminPanel>
  );
}
