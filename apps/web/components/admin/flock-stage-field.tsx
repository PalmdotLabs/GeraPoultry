'use client';

import { useId, useState } from 'react';
import { FormField } from '@/components/admin/form-layout';
import { FormSelect } from '@/components/ui/form-select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectItem } from '@/components/ui/select';

const customStage = 'custom';
const unsetStage = 'unset';
const stageOptions = ['Chicks', 'Growers', 'Layers'];

export function readStageField(fields: FormData) {
  const choice = fields.get('stageChoice');
  if (choice === customStage) return String(fields.get('customStage') ?? '');
  return typeof choice === 'string' && choice !== unsetStage
    ? choice
    : undefined;
}

export function FlockStageField({
  label,
  required,
  value,
  onValueChange,
}: {
  label: string;
  required?: boolean;
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  const id = useId();
  const [localChoice, setLocalChoice] = useState(unsetStage);
  const choice = value ?? localChoice;

  return (
    <FormField>
      <Label htmlFor={id}>{label}</Label>
      <FormSelect
        id={id}
        name="stageChoice"
        value={choice}
        onValueChange={onValueChange ?? setLocalChoice}
        required={required}
        placeholder="Choose a stage"
      >
        {!required && <SelectItem value={unsetStage}>Leave unset</SelectItem>}
        {stageOptions.map((stage) => (
          <SelectItem key={stage} value={stage}>
            {stage}
          </SelectItem>
        ))}
        <SelectItem value={customStage}>Custom stage</SelectItem>
      </FormSelect>
      {choice === customStage && (
        <>
          <Label htmlFor={`${id}-custom`}>Custom stage name</Label>
          <Input
            id={`${id}-custom`}
            name="customStage"
            required
            maxLength={120}
          />
        </>
      )}
    </FormField>
  );
}
