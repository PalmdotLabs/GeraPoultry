'use client';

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
      <div className="field">
        <label htmlFor="health-vaccineId">Vaccine</label>
        <select
          id="health-vaccineId"
          name="vaccineId"
          required
          value={vaccineId}
          onChange={(event) => setVaccineId(event.target.value)}
        >
          <option value="">Choose a vaccine</option>
          {vaccines.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>{' '}
      </div>
      {flockId && (
        <div className="field">
          <label htmlFor="health-scheduleId">Scheduled dose</label>
          <select
            id="health-scheduleId"
            name="scheduleId"
            key={vaccineId}
            defaultValue=""
          >
            <option value="">Unscheduled vaccination</option>
            {schedules
              .filter((schedule) => schedule.vaccine_id === vaccineId)
              .map((schedule) => (
                <option key={schedule.id} value={schedule.id}>
                  {schedule.dose_label}
                </option>
              ))}
          </select>{' '}
        </div>
      )}
      {(!flockId || sheds.length > 0) && (
        <div className="field">
          <label htmlFor="health-shedId">Shed {flockId && '(optional)'}</label>
          <select
            id="health-shedId"
            name="shedId"
            defaultValue=""
            required={!flockId}
          >
            <option value="">
              {flockId ? 'Whole flock' : 'Choose a shed'}
            </option>
            {sheds.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>{' '}
        </div>
      )}
      <label className="field">
        Vaccination date <input name="date" type="date" required />
      </label>
      <label className="field">
        Remarks (optional) <input name="remarks" maxLength={500} />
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
      <label className="field">
        New stage
        <input
          name="stage"
          list="flock-stage-examples"
          required
          maxLength={120}
        />
        <datalist id="flock-stage-examples">
          <option>Chicks</option>
          <option>Growers</option>
          <option>Layers</option>
        </datalist>
      </label>
    </FlockHealthForm>
  );
}
