'use client';

import { useId } from 'react';

export type Choice = { id: string; name: string };

export function Choose({
  name,
  label,
  choices,
}: {
  name: string;
  label: string;
  choices: Choice[];
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} required defaultValue="">
        <option value="">Choose {label.toLowerCase()}</option>
        {choices.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export function DateField({
  name,
  label,
  today,
}: {
  name: string;
  label: string;
  today?: string;
}) {
  return (
    <label className="field">
      {label}
      <input type="date" name={name} defaultValue={today} required />
    </label>
  );
}

export function DecimalField({
  name,
  label,
  cents = false,
}: {
  name: string;
  label: string;
  cents?: boolean;
}) {
  return (
    <label className="field">
      {label}
      <input
        name={name}
        inputMode="decimal"
        pattern={cents ? '[0-9]+(\\.[0-9]{1,2})?' : '[0-9]+(\\.[0-9]+)?'}
        maxLength={40}
        required
      />
    </label>
  );
}
