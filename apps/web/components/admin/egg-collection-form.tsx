'use client';
import { currentFarmDate } from '@/lib/server/report-date';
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
  operator,
  setupResult,
  flockResult,
  canManageSetup,
  fixedShed,
  returnTo = path,
}: {
  operator: { id: string; displayName: string };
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
    <Suspense fallback={<AdminLoadingState title="Loading placements" />}>
      <EggCollectionFields
        key={operator.id}
        operator={operator}
        sheds={sheds}
        grades={grades}
        flockResult={flockResult}
        fixedShed={fixedShed}
        returnTo={returnTo}
      />
    </Suspense>
  );
}

type EntryDraft = {
  shedId: string;
  flockId: string;
  gradeId: string;
  date: string;
  shift: string;
  quantities: typeof emptyQuantities;
  attempt: { payload: string; id: string } | null;
  state: 'Draft' | 'Unconfirmed' | 'Failed';
  time: string;
};

function EggCollectionFields({
  operator,
  sheds,
  grades,
  flockResult,
  fixedShed,
  returnTo,
}: {
  operator: { id: string; displayName: string };
  sheds: FarmSetupRecord[];
  grades: FarmSetupRecord[];
  fixedShed?: FarmSetupRecord;
  returnTo: string;
  flockResult: Promise<AdminRead<CollectionFlock[]>>;
}) {
  const [shedId, setShedId] = useState(fixedShed?.id ?? '');

  const flocks = useAdminData(use(flockResult), returnTo);
  const choices =
    flocks.data?.filter((f) => f.placements.some((s) => s.shedId === shedId)) ??
    [];
  const singleFlock = choices.length === 1 ? choices[0].id : '';
  const [flockId, setFlockId] = useState(singleFlock);
  const busy = useRef(false);
  const draftVersion = useRef<string | null>(null);
  const [date, setDate] = useState(currentFarmDate);
  const [shift, setShift] = useState('');
  const [gradeId, setGrade] = useState('');
  const [dateKey, resetDate] = useState(0);
  const [zero, setZero] = useState(false);
  const [draftInfo, setDraftInfo] = useState('');
  const [receipt, setReceipt] = useState('');
  const draftKey =
    'gera:collection:' + operator.id + ':' + (fixedShed?.id ?? 'farm');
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

  function draftAvailable() {
    try {
      const existing = localStorage.getItem(draftKey);
      if (existing && existing !== draftVersion.current) {
        setError(
          'A saved draft is waiting. Restore it or check history and discard it first.',
        );
        return false;
      }
    } catch {
      setDraftInfo('Storage unavailable. Keep this page open until saved.');
    }
    return true;
  }
  function storeDraft(state: EntryDraft['state']) {
    if (!draftAvailable()) return;
    const draft: EntryDraft = {
      shedId,
      flockId,
      gradeId,
      date,
      shift,
      quantities,
      attempt: attempt.current,
      state,
      time: new Date().toISOString(),
    };
    try {
      const encoded = JSON.stringify(draft);
      localStorage.setItem(draftKey, encoded);
      draftVersion.current = encoded;
      setDraftInfo(
        state + ' · saved on this device only. Restore to continue.',
      );
    } catch {
      setDraftInfo('Could not save a local copy. Keep this page open.');
    }
  }
  function restore() {
    try {
      const value = localStorage.getItem(draftKey);
      if (!value) {
        setDraftInfo('No draft saved here for this account.');
        return;
      }
      const d: EntryDraft = JSON.parse(value);
      if (
        ![d.shedId, d.gradeId, d.shift, d.date, d.flockId, d.time].every(
          (v) => typeof v === 'string',
        ) ||
        (d.state === 'Unconfirmed' && !d.attempt) ||
        (d.attempt &&
          (typeof d.attempt.payload !== 'string' ||
            typeof d.attempt.id !== 'string')) ||
        (fixedShed && d.shedId !== fixedShed.id) ||
        !qualityKeys.every(
          (q) =>
            typeof d.quantities[q].trays === 'string' &&
            typeof d.quantities[q].looseEggs === 'string',
        )
      )
        throw Error();
      draftVersion.current = value;
      setShedId(d.shedId);
      setGrade(d.gradeId);
      setShift(d.shift);
      setDate(d.date);
      resetDate((n) => n + 1);
      setFlockId(d.flockId);
      setQuantities(d.quantities);
      setZero(false);
      attempt.current = d.attempt;
      setError(null);
      setSaved(false);
      setDraftInfo(
        d.state +
          ' · ' +
          new Date(d.time).toLocaleString('en-IN') +
          ' · Review before submitting. No automatic upload.',
      );
    } catch {
      setDraftInfo('This draft cannot be restored. Check saved records.');
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    setError(null);
    setSaved(false);
    if (!total && !zero) {
      setError('Confirm zero eggs or enter counts.');
      return;
    }
    if (
      (choices.length && !flockId) ||
      (flockId && flockId !== 'shed' && !choices.some((f) => f.id === flockId))
    ) {
      setError('Choose the flock or explicitly record a shed-only collection.');
      return;
    }
    if (
      !sheds.some((s) => s.id === shedId) ||
      !grades.some((g) => g.id === gradeId)
    ) {
      setError('Choose a current shed and grade.');
      return;
    }
    const another =
      (event.nativeEvent as SubmitEvent).submitter?.id === 'another-grade';
    const form = event.currentTarget;
    const fields = new FormData(form);
    const input = recordEggCollectionRequestSchema.safeParse({
      collectionDate: fields.get('collectionDate'),
      shedId,
      gradeId: fields.get('gradeId'),
      flockId: flockId === 'shed' ? null : flockId || null,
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
    const id = submissionId;
    if (attempt.current && attempt.current.payload !== payload) {
      setError('Check the previous submission in history before changing it.');
      return;
    }
    if (!draftAvailable()) return;
    busy.current = true;
    attempt.current = { payload, id };
    setPending(true);
    storeDraft('Unconfirmed');
    try {
      const record = await adminApi.recordEggCollection({
        ...details,
        good,
        cracked,
        dirty,
        submissionId: id,
      });
      attempt.current = null;
      setReceipt(record.id.slice(0, 8));
      try {
        if (localStorage.getItem(draftKey) === draftVersion.current)
          localStorage.removeItem(draftKey);
        draftVersion.current = null;
        setDraftInfo('');
      } catch {
        setDraftInfo('Saved online. Discard the local copy.');
      }
      setGrade('');
      setZero(false);
      if (!another) {
        setDate(currentFarmDate());
        resetDate((n) => n + 1);
        setShift('');
        setShedId(fixedShed?.id ?? '');
        setFlockId(fixedShed ? singleFlock : '');
      }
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
        if (caught instanceof ApiClientError) {
          attempt.current = null;
          storeDraft('Failed');
        }
        setError(
          handleError(caught, 'Could not record the collection. Try again.', {
            source: 'mutation',
          }),
        );
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  if (terminalStatus === 'redirecting')
    return <AdminLoadingState title="Returning to sign in" redirecting />;
  return (
    <AdminPanel>
      {saved && (
        <FormFeedback tone="success" role="status">
          Egg collection recorded · #{receipt}.{' '}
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
          <p className="text-sm text-muted-foreground">
            Recording as {operator.displayName}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                attempt.current
                  ? setError(
                      'Restore or retry the unconfirmed entry before saving another draft.',
                    )
                  : storeDraft('Draft')
              }
            >
              Save draft
            </Button>
            <Button type="button" variant="outline" onClick={restore}>
              Restore draft
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                if (
                  window.confirm(
                    'Discard the saved draft? Check unconfirmed submissions in history first.',
                  )
                ) {
                  try {
                    localStorage.removeItem(draftKey);
                    draftVersion.current = null;
                    attempt.current = null;
                    setError(null);
                    setDraftInfo('Draft removed.');
                  } catch {
                    setDraftInfo('Cannot remove this draft.');
                  }
                }
              }}
            >
              Discard draft
            </Button>
          </div>
          <p className="text-xs text-muted-foreground" role="status">
            {draftInfo ||
              'One local draft per account on this screen. Restore before continuing a saved entry.'}
          </p>
          <FormFields>
            <FormField>
              <Label htmlFor="egg-date">Collection date</Label>
              <DatePicker
                id="egg-date"
                key={dateKey}
                defaultValue={date}
                onDateChange={setDate}
                name="collectionDate"
                required
              />
            </FormField>
            <FormField>
              <datalist id="shifts">
                <option value="Morning" />
                <option value="Afternoon" />
                <option value="Evening" />
              </datalist>
              <Label htmlFor="egg-shift">Shift</Label>
              <Input
                id="egg-shift"
                list="shifts"
                value={shift}
                onChange={(e) => setShift(e.target.value)}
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
                    const eligible = flocks.data?.filter((f) =>
                      f.placements.some((s) => s.shedId === value),
                    );
                    setFlockId(eligible?.length === 1 ? eligible[0].id : '');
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
                value={gradeId}
                onValueChange={setGrade}
                placeholder="Choose a grade"
              >
                {grades.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </FormSelect>
            </FormField>
            {shedId && choices.length > 0 && (
              <FormField>
                <Label htmlFor="egg-flock">Flock attribution</Label>
                <FormSelect
                  required
                  id="egg-flock"
                  value={flockId}
                  onValueChange={setFlockId}
                  placeholder="Choose a flock"
                >
                  {choices.map((f) => (
                    <SelectItem value={f.id} key={f.id}>
                      {f.batchCode}
                    </SelectItem>
                  ))}
                  <SelectItem value="shed">
                    Shed only · flock unknown
                  </SelectItem>
                </FormSelect>
              </FormField>
            )}
            {flocks.error && (
              <AdminErrorState
                title="Could not load flocks"
                message="Reload to attribute these eggs."
                onRetry={flocks.reload}
              />
            )}
            {shedId && (!choices.length || flockId === 'shed') && (
              <p className="text-sm">
                Shed-only eggs count in production and are excluded from flock
                lay percentage.
              </p>
            )}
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
                        inputMode="numeric"
                        min={0}
                        step={1}
                        value={quantities[quality][key]}
                        onChange={(event) => {
                          const value = event.target.value;
                          setZero(false);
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
        <div className="flex flex-wrap items-center gap-3 border-t pt-4 max-sm:sticky max-sm:bottom-0 max-sm:bg-background max-sm:pb-2">
          {total === 0 && (
            <label className="text-sm">
              <input
                type="checkbox"
                checked={zero}
                onChange={(e) => setZero(e.target.checked)}
              />{' '}
              Confirm a zero-egg collection
            </label>
          )}
          <strong className="text-sm sm:hidden">{total} eggs</strong>
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Record collection'}
          </Button>
          <Button
            type="submit"
            variant="outline"
            disabled={pending}
            id="another-grade"
          >
            Save &amp; add another grade
          </Button>
        </div>
      </form>
    </AdminPanel>
  );
}
