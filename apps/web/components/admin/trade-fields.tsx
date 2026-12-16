'use client';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/ui/date-picker';
import { FormField, FormFieldLabel } from './form-layout';
import { addDays, calculate, trays, eggCount } from '@/lib/operations';
import { Choose } from './operation-fields';

export function EggQuantity({
  label,
  onCount,
}: {
  label: string;
  onCount?: (n: number) => void;
}) {
  const [split, setSplit] = useState(false);
  const [total, setTotal] = useState('');
  const [full, setFull] = useState('');
  const [loose, setLoose] = useState('');
  const count = split ? eggCount(full, loose) : Number(total);
  function update(trayValue: string, looseValue: string) {
    setFull(trayValue);
    setLoose(looseValue);
    onCount?.(eggCount(trayValue, looseValue) ?? 0);
  }
  function toggle() {
    if (
      count === undefined ||
      count < 0 ||
      !Number.isSafeInteger(count) ||
      count > 2147483647
    )
      return;
    if (split) setTotal(count ? String(count) : '');
    else update(String(Math.floor(count / 30) || ''), String(count % 30 || ''));
    setSplit(!split);
  }
  return (
    <fieldset className="col-span-full grid gap-2">
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <button
        type="button"
        className="w-fit text-sm font-semibold text-primary underline"
        onClick={toggle}
        disabled={
          count === undefined ||
          !Number.isSafeInteger(count) ||
          count < 0 ||
          count > 2147483647
        }
      >
        {split ? 'Enter total eggs' : 'Enter trays + loose eggs'}
      </button>
      {split ? (
        <div className="grid grid-cols-2 gap-3" key="split">
          <FormFieldLabel>
            Full trays (30 eggs)
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={71582788}
              value={full}
              required={!loose}
              placeholder="0"
              onChange={(e) => update(e.target.value, loose)}
            />
          </FormFieldLabel>
          <FormFieldLabel>
            Loose eggs (0–29)
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={29}
              value={loose}
              required={!full}
              placeholder="0"
              onChange={(e) => update(full, e.target.value)}
            />
          </FormFieldLabel>
          <input type="hidden" name="eggCount" value={count ?? ''} />
        </div>
      ) : (
        <FormFieldLabel>
          Total eggs
          <Input
            name="eggCount"
            inputMode="numeric"
            type="number"
            min={1}
            max={2147483647}
            required
            value={total}
            onChange={(e) => {
              setTotal(e.target.value);
              onCount?.(Number(e.target.value));
            }}
          />
        </FormFieldLabel>
      )}
      <output className="text-sm text-muted-foreground">
        {count !== undefined &&
        Number.isSafeInteger(count) &&
        count >= 0 &&
        count <= 2147483647
          ? count + ' eggs · ' + trays(count)
          : 'Use whole counts and 0–29 loose eggs.'}
      </output>
    </fieldset>
  );
}

export function SaleTerms({ today }: { today: string }) {
  const [date, setDate] = useState(today);
  const [mode, setMode] = useState('');
  const [days, setDays] = useState('');
  const offset = mode === 'credit' ? Number(days) : mode === 'next' ? 1 : 0;
  const due =
    mode === 'custom' || !mode || (mode === 'credit' && offset < 1)
      ? ''
      : addDays(date, offset);
  return (
    <>
      <FormField>
        <DatePicker
          label="Sale date"
          name="soldOn"
          defaultValue={today}
          onDateChange={setDate}
          required
        />
      </FormField>
      <Choose
        name="termChoice"
        label="Payment terms"
        selected={mode}
        onSelect={setMode}
        choices={[
          { id: 'now', name: 'Due on sale date' },
          { id: 'next', name: 'Next day' },
          { id: 'credit', name: 'Credit in days' },
          { id: 'custom', name: 'Custom terms' },
        ]}
      />
      {mode === 'credit' && (
        <FormFieldLabel>
          Credit days
          <Input
            type="number"
            min={1}
            required
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
        </FormFieldLabel>
      )}
      {mode === 'custom' ? (
        <FormFieldLabel>
          Agreed terms
          <Input name="terms" required maxLength={120} />
        </FormFieldLabel>
      ) : (
        <input
          type="hidden"
          name="terms"
          value={
            mode === 'now'
              ? 'Due on sale date'
              : mode === 'next'
                ? 'Next day'
                : mode === 'credit'
                  ? 'Credit · ' + days + ' days'
                  : ''
          }
        />
      )}
      {mode === 'custom' ? (
        <FormField>
          <DatePicker name="dueOn" label="Due date" required />
        </FormField>
      ) : (
        <FormFieldLabel>
          Due date
          <Input name="dueOn" readOnly value={due} placeholder="Choose terms" />
        </FormFieldLabel>
      )}
      <p className="text-xs text-muted-foreground self-center">
        Record money received in Receivables, including same-day payments.
      </p>
    </>
  );
}

export function StockChange({
  label,
  balance,
  quantity,
  unit,
  add = false,
}: {
  label: string;
  balance?: string | null;
  quantity: string;
  unit: string;
  add?: boolean;
}) {
  if (balance == null) return null;
  const after = calculate(balance, quantity, add ? 'add' : 'subtract');
  const over = after?.startsWith('-');
  return (
    <p
      role="status"
      className={
        'col-span-full rounded-lg bg-muted p-3 text-sm wrap-anywhere ' +
        (over ? 'text-destructive' : '')
      }
    >
      {label} · {balance} {unit}
      {after !== undefined && (
        <strong>
          {over
            ? (unit === 'INR' ? ' · Exceeds outstanding by ' : ' · Short by ') +
              after.slice(1)
            : ' → ' + after}{' '}
          {unit}
        </strong>
      )}
    </p>
  );
}
