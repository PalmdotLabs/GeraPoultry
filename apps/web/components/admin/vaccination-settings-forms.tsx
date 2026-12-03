'use client';

import { useId, useState } from 'react';
import { FormField, FormFieldLabel } from '@/components/admin/form-layout';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { SelectItem } from '@/components/ui/select';
import { FlockHealthForm, type NamedRecord } from './flock-health-form';

export function AddVaccineForm({
  onCreated,
}: { onCreated?: (record: NamedRecord) => void } = {}) {
  return (
    <FlockHealthForm
      label="Add vaccine"
      savedMessage="Vaccine added."
      onSaved={(record, input) => {
        if (input.action === 'vaccine')
          onCreated?.({ id: record.id, name: input.name });
      }}
      makeRequest={(fields) => ({
        action: 'vaccine',
        name: String(fields.get('name')),
      })}
    >
      <FormFieldLabel>
        Vaccine name
        <Input name="name" maxLength={120} required data-initial-focus />
      </FormFieldLabel>
    </FlockHealthForm>
  );
}

export function AddScheduledDoseForm({ vaccineId }: { vaccineId: string }) {
  const ageHintId = useId();

  return (
    <FlockHealthForm
      label="Add dose"
      savedMessage="Dose added."
      makeRequest={(fields) => ({
        action: 'schedule',
        vaccineId,
        doseLabel: String(fields.get('doseLabel')),
        ageDays: Number(fields.get('ageDays')),
      })}
    >
      <FormFieldLabel>
        Dose name
        <Input
          name="doseLabel"
          placeholder="e.g. First dose or Booster"
          required
          maxLength={120}
          data-initial-focus
        />
      </FormFieldLabel>
      <FormFieldLabel>
        Age at dose (days)
        <Input
          name="ageDays"
          type="number"
          min={0}
          step={1}
          required
          aria-describedby={ageHintId}
        />
        <span
          id={ageHintId}
          className="text-xs/relaxed font-normal text-muted-foreground"
        >
          Enter how old the birds should be when this dose is due.
        </span>
      </FormFieldLabel>
    </FlockHealthForm>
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
  const timingId = useId();
  const [enabled, setEnabled] = useState(days !== null);
  const [timing, setTiming] = useState(days && days > 0 ? 'ahead' : 'due');
  const [leadDays, setLeadDays] = useState(
    days && days > 0 ? String(days) : '',
  );
  const activeProfiles = profiles.filter(({ is_active }) => is_active);
  const [selected, setSelected] = useState(() =>
    activeProfiles
      .filter(({ id }) => recipients.includes(id))
      .map(({ id }) => id),
  );
  const hasInactiveRecipients = recipients.some(
    (id) => !activeProfiles.some((profile) => profile.id === id),
  );
  const canSave = !enabled || selected.length > 0;

  return (
    <FlockHealthForm
      label="Save reminder"
      savedMessage={(_record, input) =>
        input.action === 'reminder' && input.reminderDays === undefined
          ? 'Reminder turned off.'
          : 'Reminder saved.'
      }
      reset={false}
      disabled={!canSave}
      makeRequest={(fields) => {
        const reminderEnabled = fields.get('reminder') === 'on';
        return {
          action: 'reminder',
          scheduleId,
          reminderDays: reminderEnabled
            ? fields.get('timing') === 'due'
              ? 0
              : Number(fields.get('days'))
            : undefined,
          recipientIds: reminderEnabled
            ? fields.getAll('recipients').map(String)
            : [],
        };
      }}
    >
      <label className="col-span-full flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 text-sm font-medium">
        Enable in-app reminder
        <input
          type="checkbox"
          role="switch"
          name="reminder"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
          className="peer sr-only"
          data-initial-focus
        />
        <span
          aria-hidden="true"
          className="relative h-5 w-9 shrink-0 rounded-full border border-muted-foreground bg-muted after:absolute after:top-0.5 after:left-0.5 after:size-3.5 after:rounded-full after:bg-muted-foreground after:transition-transform peer-checked:border-primary peer-checked:bg-primary peer-checked:after:translate-x-4 peer-checked:after:bg-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-card"
        />
      </label>
      {enabled && (
        <div className="col-span-full grid gap-4">
          <FormField>
            <Label htmlFor={timingId}>When to remind</Label>
            <FormSelect
              id={timingId}
              name="timing"
              value={timing}
              onValueChange={setTiming}
            >
              <SelectItem value="due">On the due date</SelectItem>
              <SelectItem value="ahead">Before the due date</SelectItem>
            </FormSelect>
          </FormField>
          {timing === 'ahead' && (
            <FormFieldLabel>
              Days before due
              <Input
                name="days"
                type="number"
                min={1}
                step={1}
                value={leadDays}
                onChange={(event) => setLeadDays(event.target.value)}
                required
              />
            </FormFieldLabel>
          )}
          <fieldset className="grid min-w-0 gap-2 text-sm">
            <legend className="mb-2 font-medium">Who gets the reminder?</legend>
            {activeProfiles.length === 0 ? (
              <p className="text-muted-foreground">
                No active recipients available.
              </p>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">
                  Select at least one active person.
                </p>
                <div className="grid max-h-44 overflow-y-auto rounded-lg border">
                  {activeProfiles.map(({ id, display_name }) => (
                    <label
                      className="flex cursor-pointer items-start gap-3 border-b px-3 py-2 last:border-0"
                      key={id}
                    >
                      <input
                        type="checkbox"
                        name="recipients"
                        value={id}
                        className="mt-0.5 size-4 shrink-0 accent-primary"
                        checked={selected.includes(id)}
                        onChange={(event) =>
                          setSelected(
                            event.target.checked
                              ? [...selected, id]
                              : selected.filter(
                                  (selectedId) => selectedId !== id,
                                ),
                          )
                        }
                      />
                      <span className="[overflow-wrap:anywhere]">
                        {display_name || id}
                      </span>
                    </label>
                  ))}
                </div>
              </>
            )}
            {hasInactiveRecipients && (
              <p className="text-xs text-muted-foreground">
                Saving removes any inactive recipients from this reminder.
              </p>
            )}
          </fieldset>
        </div>
      )}
    </FlockHealthForm>
  );
}
