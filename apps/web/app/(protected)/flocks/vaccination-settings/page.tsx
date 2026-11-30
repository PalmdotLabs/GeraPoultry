import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { PageHeader } from '@/components/admin/page-header';
import {
  VaccineReminderForm,
  VaccineSettingsForms,
} from '@/components/admin/vaccination-settings-forms';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Vaccination settings | Fieldbook' };

export default async function VaccinationSettingsPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Fflocks%2Fvaccination-settings');
  const header = (
    <PageHeader
      title="Vaccination settings"
      description="Manage scheduled doses and in-app reminders."
      actions={
        <Link className="button button-secondary" href="/flocks">
          Back to flocks
        </Link>
      }
    />
  );
  if (
    access.status === 'forbidden' ||
    !access.session.roles.some(({ code }) => code === 'admin')
  ) {
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );
  }

  const { supabase } = access;
  const [vaccines, schedules, assigned, profiles] = await Promise.all([
    supabase.from('vaccines').select('id,name').order('name'),
    supabase
      .from('vaccine_schedules')
      .select('id,vaccine_id,dose_label,age_days,reminder_days')
      .order('age_days')
      .order('id'),
    supabase
      .from('vaccine_reminder_recipients')
      .select('schedule_id,profile_id'),
    supabase
      .from('profiles')
      .select('id,display_name,is_active')
      .order('display_name')
      .order('id'),
  ]);
  if (vaccines.error || schedules.error || assigned.error || profiles.error) {
    return (
      <>
        {header}
        <p role="alert">
          Could not load vaccination settings. Reload to try again.
        </p>
      </>
    );
  }

  const vaccineNames = new Map(vaccines.data.map(({ id, name }) => [id, name]));
  return (
    <>
      {header}
      <div className="admin-detail-stack">
        <VaccineSettingsForms vaccines={vaccines.data} />
        {schedules.data.length > 0 && (
          <section className="admin-panel admin-form-panel">
            <h2>Scheduled doses and reminders</h2>
            {schedules.data.map((dose) => (
              <div key={dose.id}>
                <h3>
                  {vaccineNames.get(dose.vaccine_id)} · {dose.dose_label}
                </h3>
                <p>Due at {dose.age_days} days of age.</p>
                <VaccineReminderForm
                  scheduleId={dose.id}
                  days={dose.reminder_days}
                  profiles={profiles.data}
                  recipients={assigned.data
                    .filter(({ schedule_id }) => schedule_id === dose.id)
                    .map(({ profile_id }) => profile_id)}
                />
              </div>
            ))}
          </section>
        )}
      </div>
    </>
  );
}
