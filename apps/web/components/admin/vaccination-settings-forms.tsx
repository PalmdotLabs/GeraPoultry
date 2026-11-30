'use client';

import { FlockHealthForm, type NamedRecord } from './flock-health-form';

export function VaccineSettingsForms({
  vaccines,
}: {
  vaccines: NamedRecord[];
}) {
  return (
    <>
      <section className="admin-panel admin-form-panel">
        <h2>Add a vaccine</h2>
        <FlockHealthForm
          label="Add vaccine"
          makeRequest={(fields) => ({
            action: 'vaccine',
            name: String(fields.get('name')),
          })}
        >
          <label className="field">
            Vaccine name <input name="name" maxLength={120} required />
          </label>
        </FlockHealthForm>
        {vaccines.length > 0 && (
          <ul>
            {vaccines.map(({ id, name }) => (
              <li key={id}>{name}</li>
            ))}
          </ul>
        )}
      </section>
      <section className="admin-panel admin-form-panel">
        <h2>Add a dose to the schedule</h2>
        {vaccines.length === 0 ? (
          <p>Add a vaccine first.</p>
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
            <div className="field">
              <label htmlFor="vaccination-settings-vaccineId">Vaccine</label>
              <select
                id="vaccination-settings-vaccineId"
                name="vaccineId"
                required
                defaultValue=""
              >
                <option value="">Choose a vaccine</option>
                {vaccines.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>{' '}
            </div>
            <label className="field">
              Dose label <input name="doseLabel" required maxLength={120} />
            </label>
            <label className="field">
              Age at dose (days){' '}
              <input name="ageDays" type="number" min={0} step={1} required />
            </label>
          </FlockHealthForm>
        )}
      </section>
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
      <label className="field">
        Days before due
        <input
          name="days"
          type="number"
          step={1}
          min={0}
          defaultValue={days ?? ''}
        />
      </label>
      <fieldset className="field">
        <legend>In-app recipients</legend>
        {profiles
          .filter(({ id, is_active }) => is_active || recipients.includes(id))
          .map(({ id, display_name, is_active }) => (
            <label key={id}>
              <input
                name="recipients"
                type="checkbox"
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
