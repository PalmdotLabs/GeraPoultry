'use client';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';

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
    <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} name={name} required defaultValue="">
        <NativeSelectOption value="">Choose {label.toLowerCase()}</NativeSelectOption>
        {choices.map((choice) => (
          <NativeSelectOption key={choice.id} value={choice.id}>
            {choice.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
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
    <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
      {label}
      <Input type="date" name={name} defaultValue={today} required />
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
    <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
      {label}
      <Input
        name={name}
        inputMode="decimal"
        pattern={cents ? '[0-9]+(\\.[0-9]{1,2})?' : '[0-9]+(\\.[0-9]+)?'}
        maxLength={40}
        required
      />
    </label>
  );
}
