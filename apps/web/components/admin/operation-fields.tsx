'use client';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';

import { useId } from 'react';

export type Choice = { id: string; name: string };

export function Choose({
  name,
  label,
  choices,
  selected,
  onSelect,
}: {
  name: string;
  label: string;
  choices: Choice[];
  selected?: string;
  onSelect?: (value: string) => void;
}) {
  const id = useId();
  return (
    <FormField>
      <Label htmlFor={id}>{label}</Label>
      <FormSelect
        id={id}
        name={name}
        required
        {...(onSelect
          ? { value: selected ?? '', onValueChange: onSelect }
          : { defaultValue: selected ?? '' })}
        placeholder={`Choose ${label.toLowerCase()}`}
      >
        {choices.map((choice) => (
          <SelectItem key={choice.id} value={choice.id}>
            {choice.name}
          </SelectItem>
        ))}
      </FormSelect>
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
    <FormField>
      <DatePicker label={label} name={name} defaultValue={today} required />
    </FormField>
  );
}

export function DecimalField({
  name,
  label,
  cents = false,
  onAmount,
}: {
  name: string;
  label: string;
  cents?: boolean;
  onAmount?: (value: string) => void;
}) {
  return (
    <FormFieldLabel>
      {label}
      <Input
        name={name}
        onChange={(e) => onAmount?.(e.target.value)}
        inputMode="decimal"
        pattern={cents ? '[0-9]+(\\.[0-9]{1,2})?' : '[0-9]+(\\.[0-9]+)?'}
        maxLength={40}
        required
      />
    </FormFieldLabel>
  );
}
