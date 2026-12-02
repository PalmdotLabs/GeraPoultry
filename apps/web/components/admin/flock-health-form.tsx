'use client';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';

import { useState, type ComponentProps } from 'react';
import {
  flockHealthRequestSchema,
  type FlockHealthRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';

import { OperationForm } from './operation-form';

export function FlockHealthForm(
  props: Omit<
    ComponentProps<typeof OperationForm<FlockHealthRequest>>,
    'schema' | 'submit'
  >,
) {
  return (
    <OperationForm
      {...props}
      schema={flockHealthRequestSchema}
      submit={adminApi.recordFlockHealth}
    />
  );
}

export type NamedRecord = { id: string; name: string };

export function VaccinationForm({
  flockId,
  sheds,
  vaccines,
  schedules = [],
}: {
  flockId?: string;
  sheds: NamedRecord[];
  vaccines: NamedRecord[];
  schedules?: { id: string; vaccine_id: string; dose_label: string }[];
}) {
  const [vaccineId, setVaccineId] = useState('');
  return (
    <FlockHealthForm
      label="Record vaccination"
      onSaved={() => setVaccineId('')}
      makeRequest={(fields, submissionId) => ({
        action: 'vaccination',
        flockId,
        submissionId,
        vaccineId: String(fields.get('vaccineId')),
        shedId: String(fields.get('shedId') ?? '') || undefined,
        scheduleId: String(fields.get('scheduleId') ?? '') || undefined,
        date: String(fields.get('date')),
        remarks: String(fields.get('remarks')),
      })}
    >
      <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <Label htmlFor="health-vaccineId">Vaccine</Label>
        <NativeSelect
          id="health-vaccineId"
          name="vaccineId"
          required
          value={vaccineId}
          onChange={(event) => setVaccineId(event.target.value)}
        >
          <NativeSelectOption value="">Choose a vaccine</NativeSelectOption>
          {vaccines.map(({ id, name }) => (
            <NativeSelectOption key={id} value={id}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>{' '}
      </div>
      {flockId && (
        <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
          <Label htmlFor="health-scheduleId">Scheduled dose</Label>
          <NativeSelect
            id="health-scheduleId"
            name="scheduleId"
            key={vaccineId}
            defaultValue=""
          >
            <NativeSelectOption value="">Unscheduled vaccination</NativeSelectOption>
            {schedules
              .filter((schedule) => schedule.vaccine_id === vaccineId)
              .map((schedule) => (
                <NativeSelectOption key={schedule.id} value={schedule.id}>
                  {schedule.dose_label}
                </NativeSelectOption>
              ))}
          </NativeSelect>{' '}
        </div>
      )}
      {(!flockId || sheds.length > 0) && (
        <div className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
          <Label htmlFor="health-shedId">Shed {flockId && '(optional)'}</Label>
          <NativeSelect
            id="health-shedId"
            name="shedId"
            defaultValue=""
            required={!flockId}
          >
            <NativeSelectOption value="">
              {flockId ? 'Whole flock' : 'Choose a shed'}
            </NativeSelectOption>
            {sheds.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>{' '}
        </div>
      )}
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Vaccination date <Input name="date" type="date" required />
      </label>
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        Remarks (optional) <Input name="remarks" maxLength={500} />
      </label>
    </FlockHealthForm>
  );
}

export function StageForm({ flockId }: { flockId: string }) {
  return (
    <FlockHealthForm
      label="Record stage"
      makeRequest={(fields, submissionId) => ({
        action: 'stage',
        flockId,
        stage: String(fields.get('stage')),
        submissionId,
      })}
    >
      <label className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full has-disabled:opacity-65">
        New stage
        <Input
          name="stage"
          list="flock-stage-examples"
          required
          maxLength={120}
        />
        <datalist id="flock-stage-examples">
          <NativeSelectOption>Chicks</NativeSelectOption>
          <NativeSelectOption>Growers</NativeSelectOption>
          <NativeSelectOption>Layers</NativeSelectOption>
        </datalist>
      </label>
    </FlockHealthForm>
  );
}
