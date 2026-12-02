'use client';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { Label } from '@/components/ui/label';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';

import { useId } from 'react';

export type Choice = { id: string; name: string };

export function Choose({
  name,
  label,
  choices,
  selected,
}: {
  name: string;
  label: string;
  choices: Choice[];
  selected?: string;
}) {
  const id = useId();
  return (
    <FormField>
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} name={name} required defaultValue={selected ?? ''}>
        <NativeSelectOption value="">
          Choose {label.toLowerCase()}
        </NativeSelectOption>
        {choices.map((choice) => (
          <NativeSelectOption key={choice.id} value={choice.id}>
            {choice.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </FormField>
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
    <FormFieldLabel>
      {label}
      <Input type="date" name={name} defaultValue={today} required />
    </FormFieldLabel>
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
    <FormFieldLabel>
      {label}
      <Input
        name={name}
        inputMode="decimal"
        pattern={cents ? '[0-9]+(\\.[0-9]{1,2})?' : '[0-9]+(\\.[0-9]+)?'}
        maxLength={40}
        required
      />
    </FormFieldLabel>
  );
}
