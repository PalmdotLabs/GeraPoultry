'use client';
import { currentFarmDate } from '@/lib/server/report-date';

import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
import { Input } from '@/components/ui/input';

import { useState, type ComponentProps } from 'react';
import {
  flockHealthRequestSchema,
  type FlockHealthRequest,
} from '@poultry/validation';
import { adminApi } from './admin-api';

import { OperationForm } from './operation-form';
import { FlockStageField, readStageField } from './flock-stage-field';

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
  initialDose,
  fixedShed,
}: {
  flockId?: string;
  fixedShed?: NamedRecord;
  sheds: NamedRecord[];
  vaccines: NamedRecord[];
  initialDose?: string;
  schedules?: { id: string; vaccine_id: string; dose_label: string }[];
}) {
  const selected = schedules.find((s) => s.id === initialDose);
  const [vaccineId, setVaccineId] = useState(selected?.vaccine_id ?? '');
  const [scheduleId, setScheduleId] = useState(selected?.id ?? '');
  return (
    <FlockHealthForm
      label="Record vaccination"
      onSaved={() => {
        setVaccineId('');
        setScheduleId('');
      }}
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
          onValueChange={(id) => {
            setVaccineId(id);
            setScheduleId('');
          }}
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
            value={scheduleId}
            onValueChange={setScheduleId}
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
      <p
        role="status"
        className="col-span-full rounded-lg bg-muted p-3 text-sm"
      >
        {scheduleId
          ? 'Scheduled dose · This will mark the selected flock dose as recorded. Check coverage before saving.'
          : 'Unscheduled vaccination · Does not complete a scheduled flock dose.'}
      </p>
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
        <DatePicker
          label="Vaccination date"
          defaultValue={currentFarmDate()}
          name="date"
          required
        />
      </FormField>
      <FormFieldLabel>
        Remarks (optional) <Input name="remarks" maxLength={500} />
      </FormFieldLabel>
    </FlockHealthForm>
  );
}

export function StageForm({ flockId }: { flockId: string }) {
  const [choice, setChoice] = useState('');

  return (
    <FlockHealthForm
      label="Save stage"
      savedMessage="Flock stage updated."
      onSaved={() => setChoice('')}
      makeRequest={(fields, submissionId) => ({
        action: 'stage',
        flockId,
        stage: readStageField(fields) ?? '',
        submissionId,
      })}
    >
      <p className="col-span-full text-sm">
        Changing the stage affects the entire flock, including birds in other
        sheds.
      </p>
      <FlockStageField
        label="New stage"
        required
        value={choice}
        onValueChange={setChoice}
      />
    </FlockHealthForm>
  );
}
