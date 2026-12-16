'use client';
import { currentFarmDate } from '@/lib/server/report-date';

import { ChoiceWithSetup } from './choice-with-setup';
import { AddFarmSetupRecord } from './farm-setup-screen';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { flockBatchCodeFromUuid } from '@poultry/domain';
import { ApiClientError } from '@poultry/api-client';
import {
  createFlockRequestSchema,
  type CreateFlockRequest,
  type FarmSetupRecord,
} from '@poultry/validation';
import { adminApi } from './admin-api';
import type { Choice } from './operation-fields';
import { CheckCircle2, CircleAlert, LoaderCircle, Plus, X } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import { FlockStageField, readStageField } from './flock-stage-field';
import { FlockLoading } from './flock-workspace';
import { useAdminApiErrors } from './use-admin-data';

const formPath = '/flocks/new';
const maxBirdCount = 2_147_483_647;
const emptyPlacement = { key: 0, shedId: '', birdCount: '' };

function asNumber(value: FormDataEntryValue | string | null) {
  return typeof value === 'string' && value.trim() ? Number(value) : NaN;
}

type PlacementDraft = typeof emptyPlacement;

export function FlockArrivalForm({
  initialBatchCode,
  breeds,
  sheds,
  children,
  purchaseRequired = false,
  canManageSetup = false,
  canReadFlock = false,
  canSetStage = false,
  initialShedId,
  returnTo,
  cancelHref,
}: {
  initialBatchCode: string;
  purchaseRequired?: boolean;
  canManageSetup?: boolean;
  canReadFlock?: boolean;
  canSetStage?: boolean;
  initialShedId?: string;
  returnTo?: string;
  cancelHref?: string;
  breeds: FarmSetupRecord[];
  sheds: FarmSetupRecord[];
  children?: ReactNode;
}) {
  const [batchCode, setBatchCode] = useState(initialBatchCode);
  const [batchError, setBatchError] = useState<string | null>(null);
  const batchInput = useRef<HTMLInputElement>(null);
  const [birdsHoused, setBirdsHoused] = useState('');
  const [placements, setPlacements] = useState<PlacementDraft[]>([
    { ...emptyPlacement, shedId: initialShedId ?? '' },
  ]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placementError, setPlacementError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{
    id: string;
    batchCode: string;
    birdsHoused: number;
    initialStage?: string;
    placements: CreateFlockRequest['placements'];
  } | null>(null);
  const nextKey = useRef(1);
  const attempt = useRef<{ payload: string; id: string } | null>(null);
  const { handleError, terminalStatus } = useAdminApiErrors(
    returnTo ?? (purchaseRequired ? `${formPath}?purchase=chicks` : formPath),
  );
  const allocated = placements.reduce(
    (sum, row) => sum + (Number(row.birdCount) || 0),
    0,
  );
  const housed = Number(birdsHoused);
  const remaining = housed - allocated;
  const allocationStatus = !housed
    ? 'Enter the number of birds housed'
    : remaining === 0
      ? 'Fully allocated'
      : `${Math.abs(remaining).toLocaleString('en-IN')} ${remaining > 0 ? 'remaining' : 'over the housed count'}`;
  const selectedSheds = new Set(placements.map(({ shedId }) => shedId));

  function resetFeedback() {
    setError(null);
    setPlacementError(null);
  }

  function updateRow(
    key: number,
    value: Partial<Pick<PlacementDraft, 'shedId' | 'birdCount'>>,
  ) {
    setPlacements((rows) =>
      rows.map((row) => (row.key === key ? { ...row, ...value } : row)),
    );
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || saved) return;
    resetFeedback();
    setBatchError(null);

    const form = new FormData(event.currentTarget);
    const withAttemptId = createFlockRequestSchema.safeParse({
      batchCode: form.get('batchCode'),
      breedId: form.get('breedId'),
      arrivalDate: form.get('arrivalDate'),
      ageAtArrival: asNumber(form.get('ageAtArrival')),
      ageUnit: form.get('ageUnit'),
      initialStage: readStageField(form),
      birdsHoused: asNumber(birdsHoused),
      placements: placements.map(({ shedId, birdCount }) => ({
        shedId,
        birdCount: asNumber(birdCount),
      })),
      submissionId: attempt.current?.id ?? crypto.randomUUID(),
      purchase:
        purchaseRequired || form.get('includePurchase')
          ? {
              supplierId: String(form.get('purchaseSupplier')),
              purchasedOn: String(form.get('purchaseDate')),
              purchaseCost: String(form.get('purchaseCost')),
            }
          : undefined,
    });
    if (!withAttemptId.success) {
      const issues = withAttemptId.error.issues;
      const splitIssue = issues.find(({ path }) => path[0] === 'placements');
      if (splitIssue) {
        setPlacementError(
          splitIssue.path.length === 1
            ? splitIssue.message
            : 'Choose a shed and enter a positive whole bird count for each placement.',
        );
      }
      if (issues.some(({ path }) => path[0] === 'purchase')) {
        setError('Choose a supplier and enter a purchase date and cost.');
      } else if (issues.some(({ path }) => path[0] === 'initialStage')) {
        setError('Enter a flock stage name between 1 and 120 characters.');
      } else if (issues.some(({ path }) => path[0] !== 'placements')) {
        setError('Check the batch ID, arrival date, and bird details.');
      }
      return;
    }

    const { submissionId, ...values } = withAttemptId.data;
    const payload = JSON.stringify({
      ...values,
      placements: [...values.placements].sort((left, right) =>
        left.shedId.localeCompare(right.shedId),
      ),
    });
    const current = attempt.current;
    const id =
      current && current.payload !== payload
        ? crypto.randomUUID()
        : submissionId;
    attempt.current = { payload, id };
    const input: CreateFlockRequest = { ...values, submissionId: id };
    setPending(true);
    let duplicateBatch = false;
    try {
      const { id } = await adminApi.createFlock(input);
      setSaved({
        id,
        batchCode: input.batchCode,
        birdsHoused: input.birdsHoused,
        initialStage: input.initialStage,
        placements: input.placements,
      });
    } catch (caught) {
      const batchIssue =
        caught instanceof ApiClientError
          ? caught.issues.find(({ path }) => path[0] === 'batchCode')
          : undefined;
      if (batchIssue) {
        duplicateBatch = true;
        setBatchError(batchIssue.message);
      } else if (
        caught instanceof ApiClientError &&
        (caught.status === null ||
          caught.status >= 500 ||
          caught.code === 'INVALID_RESPONSE')
      ) {
        setError('Could not confirm the save. Retry with the same details.');
      } else {
        setError(
          handleError(caught, 'Could not register the flock. Try again.', {
            source: 'mutation',
          }),
        );
      }
    } finally {
      setPending(false);
      if (duplicateBatch)
        requestAnimationFrame(() => batchInput.current?.focus());
    }
  }

  if (terminalStatus === 'redirecting')
    return <FlockLoading label="Returning to sign in" />;
  if (saved) {
    return (
      <Card className="max-w-3xl">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CheckCircle2 aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle role="status">
              Registered batch {saved.batchCode}
            </EmptyTitle>
            <EmptyDescription>
              {saved.birdsHoused.toLocaleString('en-IN')} birds housed. Initial
              placement
            </EmptyDescription>
            {saved.initialStage && (
              <p className="text-sm font-medium wrap-anywhere">
                Initial stage · {saved.initialStage}
              </p>
            )}
          </EmptyHeader>
          <ul
            aria-label="Initial shed placements"
            className="grid w-full max-w-sm divide-y rounded-lg border text-sm"
          >
            {saved.placements.map(({ shedId, birdCount }) => (
              <li
                key={shedId}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <Link
                  href={`/sheds/${shedId}`}
                  className="font-semibold text-primary hover:underline"
                >
                  {sheds.find(({ id }) => id === shedId)?.name ?? shedId}
                </Link>
                <span className="tabular-nums">
                  {birdCount.toLocaleString('en-IN')} birds
                </span>
              </li>
            ))}
          </ul>
          <EmptyContent className="max-w-none flex-row flex-wrap justify-center">
            {canReadFlock && (
              <Button asChild>
                <Link href={`/flocks/${saved.id}/mortality`}>View flock</Link>
              </Button>
            )}
            <Button asChild variant={canReadFlock ? 'outline' : 'default'}>
              <Link href="/sheds">View sheds</Link>
            </Button>
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                attempt.current = null;
                setBatchCode(flockBatchCodeFromUuid(crypto.randomUUID()));
                setBirdsHoused('');
                setPlacements([
                  { ...emptyPlacement, shedId: initialShedId ?? '' },
                ]);
                setSaved(null);
              }}
            >
              Register another flock
            </Button>
          </EmptyContent>
        </Empty>
      </Card>
    );
  }

  return (
    <form
      className="grid max-w-4xl gap-4"
      method="post"
      onSubmit={save}
      onChange={resetFeedback}
    >
      <FormSection title="Batch details" disabled={pending}>
        <div className="grid items-start gap-4 @min-[340px]:grid-cols-2 @min-[650px]:grid-cols-3">
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="flock-batch-code">Batch ID</Label>
            <Input
              id="flock-batch-code"
              name="batchCode"
              ref={batchInput}
              value={batchCode}
              onChange={(event) => {
                setBatchCode(event.target.value);
                setBatchError(null);
              }}
              aria-invalid={Boolean(batchError)}
              aria-describedby={batchError ? 'flock-batch-error' : undefined}
              required
              maxLength={120}
              autoComplete="off"
            />
            {batchError && (
              <p
                id="flock-batch-error"
                className="text-sm text-destructive"
                role="alert"
              >
                {batchError}
              </p>
            )}
          </div>
          <ChoiceWithSetup
            name="breedId"
            label="Breed"
            choices={breeds}
            setup={
              canManageSetup
                ? {
                    label: 'Add breed',
                    form: (onCreated) => (
                      <AddFarmSetupRecord kind="breeds" onCreated={onCreated} />
                    ),
                  }
                : undefined
            }
          />
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="flock-arrival-date">Arrival date</Label>
            <DatePicker
              id="flock-arrival-date"
              defaultValue={currentFarmDate()}
              name="arrivalDate"
              required
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="flock-birds-housed">Birds housed</Label>
            <Input
              id="flock-birds-housed"
              name="birdsHoused"
              type="number"
              min={1}
              max={maxBirdCount}
              required
              value={birdsHoused}
              onChange={(event) => setBirdsHoused(event.target.value)}
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="flock-arrival-age">Age at arrival</Label>
            <Input
              id="flock-arrival-age"
              name="ageAtArrival"
              type="number"
              min={0}
              max={maxBirdCount}
              required
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="flock-age-unit">Age unit</Label>
            <FormSelect id="flock-age-unit" name="ageUnit" defaultValue="days">
              <SelectItem value="days">Days</SelectItem>
              <SelectItem value="weeks">Weeks</SelectItem>
            </FormSelect>
          </div>
        </div>
        {canSetStage && (
          <div className="grid gap-2 border-t pt-4 @min-[340px]:max-w-xs">
            <FlockStageField label="Initial flock stage (optional)" />
            <p className="text-sm text-muted-foreground">
              Applies to this flock across all sheds.
            </p>
          </div>
        )}
      </FormSection>

      <FormSection title="Initial shed placement" disabled={pending}>
        <div className="grid gap-3 rounded-lg bg-muted/55 p-4">
          <div
            className="flex flex-wrap items-center justify-between gap-2 text-sm"
            role="status"
          >
            <span className="font-medium tabular-nums">
              {allocated.toLocaleString('en-IN')}
              {housed > 0 ? ` of ${housed.toLocaleString('en-IN')}` : ''} birds
              allocated
            </span>
            <Badge
              variant={housed > 0 && remaining < 0 ? 'destructive' : 'outline'}
            >
              {allocationStatus}
            </Badge>
          </div>
          <Progress
            aria-label="Birds allocated to sheds"
            value={
              housed > 0
                ? Math.min(100, Math.max(0, (100 * allocated) / housed))
                : 0
            }
          />
        </div>
        {placements.map((row, index) => (
          <div className="flex flex-wrap items-end gap-3" key={row.key}>
            <div className="grid min-w-0 flex-[2_1_180px] gap-2">
              <Label htmlFor={`flock-shed-${row.key}`}>Shed {index + 1}</Label>
              <FormSelect
                id={`flock-shed-${row.key}`}
                required
                value={row.shedId}
                onValueChange={(value) => updateRow(row.key, { shedId: value })}
                placeholder="Choose a shed"
              >
                {sheds.map(({ id, name }) => (
                  <SelectItem
                    key={id}
                    value={id}
                    disabled={id !== row.shedId && selectedSheds.has(id)}
                  >
                    {name}
                  </SelectItem>
                ))}
              </FormSelect>
            </div>
            <div className="grid min-w-0 flex-[1_1_140px] gap-2">
              <Label htmlFor={`flock-count-${row.key}`}>
                Birds in shed {index + 1}
              </Label>
              <Input
                id={`flock-count-${row.key}`}
                type="number"
                min={1}
                max={maxBirdCount}
                required
                value={row.birdCount}
                onChange={(event) =>
                  updateRow(row.key, { birdCount: event.target.value })
                }
              />
            </div>
            {placements.length > 1 && (
              <Button
                variant="outline"
                size="icon"
                type="button"
                aria-label={`Remove shed placement ${index + 1}`}
                onClick={() => {
                  resetFeedback();
                  setPlacements((rows) =>
                    rows.filter(({ key }) => key !== row.key),
                  );
                }}
              >
                <X aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
        {placementError && (
          <FormError title="Check shed placement" message={placementError} />
        )}
        {placements.length < sheds.length && (
          <Button
            variant="outline"
            type="button"
            className="justify-self-start"
            onClick={() => {
              const key = nextKey.current++;
              resetFeedback();
              setPlacements((rows) => [
                ...rows,
                { key, shedId: '', birdCount: '' },
              ]);
            }}
          >
            <Plus aria-hidden="true" /> Add a shed
          </Button>
        )}
      </FormSection>

      {children && (
        <fieldset className="m-0 min-w-0 p-0" disabled={pending}>
          {children}
        </fieldset>
      )}
      {error && <FormError title="Could not register flock" message={error} />}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        <Button asChild variant="ghost">
          <Link
            href={
              cancelHref ?? (purchaseRequired ? '/chick-purchases' : '/flocks')
            }
          >
            Cancel
          </Link>
        </Button>
        <Button size="lg" type="submit" disabled={pending}>
          {pending && (
            <LoaderCircle
              className="motion-safe:animate-spin"
              aria-hidden="true"
            />
          )}
          {pending ? 'Registering…' : 'Register flock'}
        </Button>
        <span role="status" className="sr-only">
          {pending && 'Saving flock registration'}
        </span>
      </div>
    </form>
  );
}

function FormSection({
  title,
  disabled,
  children,
}: {
  title: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Card className="gap-0 p-4 sm:p-5">
      <fieldset className="m-0 grid min-w-0 gap-4 p-0" disabled={disabled}>
        <legend className="mb-4 p-0 text-base font-semibold">{title}</legend>
        {children}
      </fieldset>
    </Card>
  );
}

function FormError({ title, message }: { title: string; message: string }) {
  return (
    <Alert role="alert" variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

export function FlockPurchaseFields({
  suppliers,
  required = false,
}: {
  suppliers: Choice[];
  required?: boolean;
}) {
  const [includePurchase, setIncludePurchase] = useState(false);
  return (
    <FormSection title="Chick purchase">
      {!required && (
        <div className="flex items-center gap-2">
          <Checkbox
            id="flock-purchase"
            name="includePurchase"
            checked={includePurchase}
            onCheckedChange={(checked) => setIncludePurchase(checked === true)}
          />
          <Label htmlFor="flock-purchase">
            Record a chick purchase with this arrival
          </Label>
        </div>
      )}
      {(required || includePurchase) && (
        <div className="grid gap-4 @min-[560px]:grid-cols-3">
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="flock-supplier">Supplier</Label>
            <FormSelect
              id="flock-supplier"
              name="purchaseSupplier"
              required
              defaultValue=""
              placeholder="Choose supplier"
            >
              {suppliers.map(({ id, name }) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </FormSelect>
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="flock-purchase-date">Purchase date</Label>
            <DatePicker
              id="flock-purchase-date"
              defaultValue={currentFarmDate()}
              name="purchaseDate"
              required
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="flock-purchase-cost">Total purchase cost (₹)</Label>
            <Input
              id="flock-purchase-cost"
              name="purchaseCost"
              inputMode="decimal"
              pattern={'[0-9]+(\\.[0-9]+)?'}
              maxLength={40}
              required
            />
          </div>
        </div>
      )}
    </FormSection>
  );
}
