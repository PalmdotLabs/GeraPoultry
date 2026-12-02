'use client';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyRecords } from '@/components/admin/empty-records';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { AdminPanel } from '@/components/admin/admin-panel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  NativeSelect,
  NativeSelectOption,
} from '@/components/ui/native-select';

import { FlockHealthForm, type NamedRecord } from './flock-health-form';

export function VaccineSettingsForms({
  vaccines,
}: {
  vaccines: NamedRecord[];
}) {
  return (
    <>
      <AdminPanel>
        <h2 className="text-lg font-semibold tracking-tight">Add a vaccine</h2>
        <FlockHealthForm
          label="Add vaccine"
          makeRequest={(fields) => ({
            action: 'vaccine',
            name: String(fields.get('name')),
          })}
        >
          <FormFieldLabel>
            Vaccine name <Input name="name" maxLength={120} required />
          </FormFieldLabel>
        </FlockHealthForm>
        {vaccines.length > 0 && (
          <ul>
            {vaccines.map(({ id, name }) => (
              <li key={id}>{name}</li>
            ))}
          </ul>
        )}
      </AdminPanel>
      <AdminPanel>
        <h2 className="text-lg font-semibold tracking-tight">
          Add a dose to the schedule
        </h2>
        {vaccines.length === 0 ? (
          <EmptyRecords>Add a vaccine first.</EmptyRecords>
        ) : (
          <FlockHealthForm
            label="Add scheduled dose"
            makeRequest={(fields) => ({
              action: 'schedule',
              vaccineId: String(fields.get('vaccineId')),
              doseLabel: String(fields.get('doseLabel')),
              ageDays: Number(fields.get('ageDays')),
            })}
          >
            <FormField>
              <Label htmlFor="vaccination-settings-vaccineId">Vaccine</Label>
              <NativeSelect
                id="vaccination-settings-vaccineId"
                name="vaccineId"
                required
                defaultValue=""
              >
                <NativeSelectOption value="">
                  Choose a vaccine
                </NativeSelectOption>
                {vaccines.map(({ id, name }) => (
                  <NativeSelectOption key={id} value={id}>
                    {name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>{' '}
            </FormField>
            <FormFieldLabel>
              Dose label <Input name="doseLabel" required maxLength={120} />
            </FormFieldLabel>
            <FormFieldLabel>
              Age at dose (days){' '}
              <Input name="ageDays" type="number" min={0} step={1} required />
            </FormFieldLabel>
          </FlockHealthForm>
        )}
      </AdminPanel>
    </>
  );
}

export function VaccineReminderForm({
  scheduleId,
  days,
  recipients,
  profiles,
}: {
  scheduleId: string;
  days: number | null;
  recipients: string[];
  profiles: { id: string; display_name: string | null; is_active: boolean }[];
}) {
  return (
    <FlockHealthForm
      label="Save reminder"
      reset={false}
      makeRequest={(fields) => ({
        action: 'reminder',
        scheduleId,
        reminderDays:
          fields.get('days') === '' ? undefined : Number(fields.get('days')),
        recipientIds: fields.getAll('recipients').map(String),
      })}
    >
      <FormFieldLabel>
        Days before due
        <Input
          name="days"
          type="number"
          step={1}
          min={0}
          defaultValue={days ?? ''}
        />
      </FormFieldLabel>
      <fieldset className="grid min-w-0 content-start gap-2 text-sm font-medium [&_[data-slot=native-select-wrapper]]:w-full">
        <legend>In-app recipients</legend>
        {profiles
          .filter(({ id, is_active }) => is_active || recipients.includes(id))
          .map(({ id, display_name, is_active }) => (
            <label className="flex items-start gap-2 py-1" key={id}>
              <Checkbox
                className="mt-0.5"
                name="recipients"
                value={id}
                defaultChecked={recipients.includes(id)}
              />{' '}
              {display_name || id}
              {!is_active && ' (inactive)'}
            </label>
          ))}
      </fieldset>
      <p>
        To turn off this reminder, clear the timing and deselect all recipients.
      </p>
    </FlockHealthForm>
  );
}
