'use client';

import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
import { Input, setInputValue } from '@/components/ui/input';

import { useRef, useState, type ComponentProps } from 'react';
import {
  flockHealthRequestSchema,
  type FlockHealthRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';

import { OperationForm } from './operation-form';

export function FlockHealthForm(
  props: Omit<
    ComponentProps<typeof OperationForm<FlockHealthRequest, { id: string }>>,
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
  fixedShed,
}: {
  flockId?: string;
  fixedShed?: NamedRecord;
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
        shedId:
          fixedShed?.id ?? (String(fields.get('shedId') ?? '') || undefined),
        scheduleId: String(fields.get('scheduleId') ?? '') || undefined,
        date: String(fields.get('date')),
        remarks: String(fields.get('remarks')),
      })}
    >
      <FormField>
        <Label htmlFor="health-vaccineId">Vaccine</Label>
        <FormSelect
          id="health-vaccineId"
          name="vaccineId"
          required
          value={vaccineId}
          onValueChange={setVaccineId}
          placeholder="Choose a vaccine"
        >
          {vaccines.map(({ id, name }) => (
            <SelectItem key={id} value={id}>
              {name}
            </SelectItem>
          ))}
        </FormSelect>{' '}
      </FormField>
      {flockId && (
        <FormField>
          <Label htmlFor="health-scheduleId">Scheduled dose</Label>
          <FormSelect
            id="health-scheduleId"
            name="scheduleId"
            key={vaccineId}
            defaultValue=""
            allowEmpty
            placeholder="Unscheduled vaccination"
          >
            {schedules
              .filter((schedule) => schedule.vaccine_id === vaccineId)
              .map((schedule) => (
                <SelectItem key={schedule.id} value={schedule.id}>
                  {schedule.dose_label}
                </SelectItem>
              ))}
          </FormSelect>{' '}
        </FormField>
      )}
      {fixedShed ? (
        <FormFieldLabel>
          Shed <Input value={fixedShed.name} readOnly />
        </FormFieldLabel>
      ) : (
        (!flockId || sheds.length > 0) && (
          <FormField>
            <Label htmlFor="health-shedId">
              Shed {flockId && '(optional)'}
            </Label>
            <FormSelect
              id="health-shedId"
              name="shedId"
              defaultValue=""
              required={!flockId}
              allowEmpty
              placeholder={flockId ? 'Whole flock' : 'Choose a shed'}
            >
              {sheds.map(({ id, name }) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </FormSelect>{' '}
          </FormField>
        )
      )}
      <FormField>
        <DatePicker label="Vaccination date" name="date" required />
      </FormField>
      <FormFieldLabel>
        Remarks (optional) <Input name="remarks" maxLength={500} />
      </FormFieldLabel>
    </FlockHealthForm>
  );
}

export function StageForm({ flockId }: { flockId: string }) {
  const stageInput = useRef<HTMLInputElement>(null);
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
      <FormField>
        <Label htmlFor="health-stage">New stage</Label>
        <Input
          ref={stageInput}
          id="health-stage"
          name="stage"
          required
          maxLength={120}
        />
        <FormSelect
          aria-label="Stage examples"
          placeholder="Stage examples"
          value=""
          onValueChange={(stage) => {
            if (!stageInput.current) return;
            setInputValue(stageInput.current, stage);
          }}
        >
          {['Chicks', 'Growers', 'Layers'].map((stage) => (
            <SelectItem key={stage} value={stage}>
              {stage}
            </SelectItem>
          ))}
        </FormSelect>
      </FormField>
    </FlockHealthForm>
  );
}
