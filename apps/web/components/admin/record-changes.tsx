'use client';
import {
  correctionPreview,
  brokerageMethods,
} from '@poultry/validation/quantities';
import { FormSelect } from '@/components/ui/form-select';
import { useState, useRef, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { type PostingReview } from '@poultry/validation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormFeedback } from './form-feedback';
import { FormFieldLabel, FormFields } from './form-layout';

function useChange(refresh = true) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const router = useRouter();
  async function submit(input: unknown) {
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/v1/admin-changes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const body = await response.json();
      if (!response.ok) {
        setError(
          body.error?.message ?? 'Could not save. Review the entry and retry.',
        );
        return;
      }
      setDone(true);
      if (refresh) router.refresh();
    } catch {
      setError(
        'Save unconfirmed. Check the record before changing your submission.',
      );
    } finally {
      setPending(false);
    }
  }
  return { submit, pending, done, error };
}

export function CountEditor({
  flock,
  shed,
  date,
  hens,
  revision,
}: {
  flock: string;
  shed: string;
  date: string;
  hens: number | null;
  revision: number;
}) {
  const { submit, pending, error, done } = useChange();
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = form.get('hens');
    void submit({
      action: 'hens',
      flock,
      shed,
      date,
      hens: value === '' ? null : Number(value),
      revision,
      reason: form.get('reason') ?? '',
    });
  }
  return (
    <details>
      <summary className="cursor-pointer text-primary underline">
        {hens === null ? 'Add count' : 'Edit count'}
      </summary>
      <form className="mt-3 grid min-w-40 gap-2" onSubmit={save}>
        <FormFieldLabel>
          Live laying hens on {date}
          <Input
            type="number"
            name="hens"
            min="0"
            max="2147483647"
            required={hens === null}
            defaultValue={hens ?? ''}
          />
        </FormFieldLabel>
        {hens !== null && <p>Clear the field to remove an incorrect count.</p>}
        {revision > 0 && (
          <FormFieldLabel>
            Reason
            <Input name="reason" maxLength={500} required />
          </FormFieldLabel>
        )}
        {error && <FormFeedback tone="error">{error}</FormFeedback>}
        <Button size="sm" disabled={pending || done}>
          {pending ? 'Saving…' : done ? 'Saved' : 'Save count'}
        </Button>
      </form>
    </details>
  );
}

export function ChangeEditor({
  review,
  back,
}: {
  review: PostingReview;
  back: string;
}) {
  const { submit, pending, error, done } = useChange(false);
  const [replace, setReplace] = useState<boolean | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const submission = useRef('');
  const root = review.entries[0];
  const [edited, setEdited] = useState(review.fields);
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (replace === null || !confirmed || pending) return;
    const form = new FormData(e.currentTarget);
    submission.current ||= crypto.randomUUID();
    const fields = replace
      ? Object.fromEntries(
          Object.keys(review.fields).map((k) => [k, form.get(k)]),
        )
      : null;
    void submit({
      action: 'posting',
      id: root.id,
      kind: root.kind,
      token: review.token,
      fields,
      reason: form.get('reason'),
      submissionId: submission.current,
    });
  }
  if (done)
    return (
      <p role="status">
        Changes saved.{' '}
        <a className="underline" href={back}>
          Return to entries
        </a>
      </p>
    );
  return (
    <form className="grid gap-5" onSubmit={save}>
      <fieldset
        disabled={pending}
        className="grid min-w-0 gap-4"
        onChange={() => {
          setConfirmed(false);
          submission.current = '';
        }}
      >
        <legend className="mb-3 font-semibold">Choose an action</legend>
        <div className="grid gap-1 rounded-xl bg-muted p-4 text-sm">
          <strong>What reversing these records changes</strong>
          {review.entries.some((r) => r.kind === 'customer_sales') && (
            <p>
              Each listed sale restores the issued stock, removes its sale value
              and cancels its tray dispatch. This does not mean goods were
              physically returned.
            </p>
          )}
          {review.entries.some((r) => r.kind === 'customer_payments') && (
            <p>
              Listed receipts leave collections. A surviving sale becomes due
              again by that amount. No refund is sent.
            </p>
          )}
          {review.entries.some((r) => r.kind === 'plastic_tray_activity') && (
            <p>
              Reversing plastic returns, damage or reductions adds those trays
              back to the customer balance.
            </p>
          )}
          {review.entries.some(
            (r) => r.kind === 'egg_collections' || r.kind === 'egg_purchases',
          ) && (
            <p>
              Listed egg receipts leave stock. Farm collections also leave
              production reports.
            </p>
          )}
          {review.entries.some((r) => r.kind === 'feed_batches') && (
            <p>Finished feed is removed and ingredients are restored.</p>
          )}
          {review.entries.length > 1 && (
            <strong>
              Only the first entry can be replaced. Re-enter any valid linked
              records separately.
            </strong>
          )}
        </div>
        <label>
          <input
            type="radio"
            name="mode"
            checked={replace === false}
            required
            onChange={() => setReplace(false)}
          />{' '}
          Reverse all listed entries
        </label>
        {Object.keys(review.fields).length > 0 && (
          <label>
            <input
              type="radio"
              name="mode"
              checked={replace === true}
              onChange={() => {
                setEdited(review.fields);
                setReplace(true);
              }}
            />{' '}
            Reverse all listed entries and replace the selected entry with
            corrected details
          </label>
        )}
        {replace && (
          <>
            {root.kind === 'ingredient_purchases' ? (
              <p className="text-sm">
                The replacement updates ingredient stock and any brokerage
                charge. Existing broker payments and posted batch costs stay
                unchanged.
              </p>
            ) : root.kind === 'broker_payments' ? (
              <p className="text-sm">
                The corrected payment changes the broker balance. No money is
                transferred.
              </p>
            ) : (
              <p className="text-sm">
                Only the first entry will be replaced. Linked records, including
                payments, will stay reversed. Re-enter any valid ones
                separately. Stock allocation and batch costs use current
                balances.
              </p>
            )}
            {root.kind === 'flocks' && (
              <p className="text-sm text-destructive">
                The replacement keeps the original breed and arrival placements.
                Stage changes, counts, purchases, vaccinations and other linked
                entries will stay reversed.
              </p>
            )}
            <FormFields>
              {Object.entries(review.fields).map(([key, value]) => (
                <FormFieldLabel key={key} className="capitalize">
                  {key.replaceAll('_', ' ')}
                  {key === 'brokerage_method' ? (
                    <FormSelect
                      name={key}
                      value={edited[key]}
                      onValueChange={(method) => {
                        setConfirmed(false);
                        submission.current = '';
                        setEdited({ ...edited, [key]: method });
                      }}
                    >
                      {brokerageMethods.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </FormSelect>
                  ) : key === 'kind' || key === 'age_unit' ? (
                    <FormSelect
                      className="h-9 rounded-md border bg-background px-2"
                      name={key}
                      defaultValue={value}
                    >
                      {(key === 'age_unit'
                        ? ['days', 'weeks']
                        : ['good', 'damaged', 'adjustment']
                      ).map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </FormSelect>
                  ) : (
                    <Input
                      type={/(_date|_on)$/.test(key) ? 'date' : 'text'}
                      name={key}
                      defaultValue={value}
                      onChange={(e) =>
                        setEdited({ ...edited, [key]: e.target.value })
                      }
                      required={
                        ![
                          'plastic_price',
                          'paper_price',
                          'loose_price',
                        ].includes(key) &&
                        key !== 'remarks' &&
                        !(
                          key === 'quantity' &&
                          root.kind === 'medicine_purchases'
                        )
                      }
                    />
                  )}
                  <span className="text-xs font-normal normal-case text-muted-foreground">
                    Original · {value || 'Empty'}
                  </span>
                </FormFieldLabel>
              ))}
            </FormFields>
          </>
        )}
        <FormFieldLabel>
          Reason for change
          <Input required name="reason" maxLength={500} />
        </FormFieldLabel>
      </fieldset>
      {replace !== null && review.brokerEffect?.name && (
        <p role="status" className="rounded-md bg-muted p-3 font-medium">
          {correctionPreview(review.brokerEffect, replace ? edited : null)}
        </p>
      )}
      <label className="text-sm">
        <input
          type="checkbox"
          required
          disabled={pending}
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
        />{' '}
        I reviewed all {review.entries.length} entries and their stock and
        payment effects.
      </label>
      {error && <FormFeedback tone="error">{error}</FormFeedback>}
      <div className="flex flex-wrap items-center gap-4">
        <Button
          variant="destructive"
          disabled={!confirmed || pending || replace === null}
        >
          {pending
            ? 'Saving…'
            : replace
              ? 'Confirm correction'
              : 'Confirm reversal'}
        </Button>
        <a href={back} className="text-sm underline">
          Cancel
        </a>
      </div>
    </form>
  );
}
