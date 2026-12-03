import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { WorkspaceOverlay } from '@/components/admin/workspace-overlay';
import { EmptyRecords } from '@/components/admin/empty-records';
import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Bell, BellOff, Plus, Syringe } from 'lucide-react';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { PageHeader } from '@/components/admin/page-header';
import {
  VaccineReminderForm,
  AddVaccineForm,
  AddScheduledDoseForm,
} from '@/components/admin/vaccination-settings-forms';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Vaccination settings' };

export default async function VaccinationSettingsPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Fsettings%2Fvaccinations');
  const header = (
    <PageHeader
      title="Vaccination settings"
      description="Set the age for each vaccine dose and choose who gets an in-app reminder."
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
        <FarmListRetry
          title="Could not load vaccination settings"
          message="Try loading these records again."
        />
      </>
    );
  }

  const dosesByVaccine = Map.groupBy(schedules.data, (dose) => dose.vaccine_id);
  const assignmentsByDose = Map.groupBy(
    assigned.data,
    (row) => row.schedule_id,
  );
  const profilesById = new Map(
    profiles.data.map((profile) => [profile.id, profile]),
  );
  return (
    <>
      <Link
        href="/settings"
        className="inline-flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to settings
      </Link>
      <PageHeader
        title="Vaccination settings"
        description="Set the age for each vaccine dose and choose who gets an in-app reminder."
        actions={
          <div className="grid justify-items-start gap-1 sm:justify-items-end">
            <WorkspaceOverlay
              title="Add vaccine"
              trigger={
                <>
                  <Plus className="size-4" aria-hidden="true" /> Add vaccine
                </>
              }
              primary
            >
              <AddVaccineForm />
            </WorkspaceOverlay>
          </div>
        }
      />
      <section className="grid gap-4" aria-labelledby="vaccination-schedule">
        <h2 id="vaccination-schedule" className="text-lg font-semibold">
          Vaccination schedule
        </h2>
        {vaccines.data.length === 0 && (
          <EmptyRecords>No vaccines added yet.</EmptyRecords>
        )}
        {vaccines.data.map((vaccine) => {
          const doses = dosesByVaccine.get(vaccine.id) ?? [];
          return (
            <AdminPanel
              key={vaccine.id}
              aria-labelledby={`vaccine-${vaccine.id}`}
              className="gap-0 p-0 sm:p-0"
            >
              <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="area-icon size-9 shrink-0"
                    aria-hidden="true"
                  >
                    <Syringe className="size-4" />
                  </span>
                  <h3
                    id={`vaccine-${vaccine.id}`}
                    className="min-w-0 text-base font-semibold [overflow-wrap:anywhere]"
                  >
                    {vaccine.name}
                  </h3>
                </div>
                <div className="grid shrink-0 justify-items-end gap-1">
                  <WorkspaceOverlay
                    title={`Add dose for ${vaccine.name}`}
                    trigger={
                      <>
                        <Plus className="size-4" aria-hidden="true" /> Add dose
                      </>
                    }
                  >
                    <AddScheduledDoseForm vaccineId={vaccine.id} />
                  </WorkspaceOverlay>
                </div>
              </header>
              {doses.length === 0 ? (
                <EmptyRecords className="m-4 sm:mx-6">
                  No doses scheduled. Add a dose to set its age.
                </EmptyRecords>
              ) : (
                <ul className="divide-y px-4 sm:px-6">
                  {doses.map((dose) => {
                    const recipients = (
                      assignmentsByDose.get(dose.id) ?? []
                    ).map(({ profile_id }) => profile_id);
                    const reminderDays = dose.reminder_days;
                    const ReminderIcon = reminderDays === null ? BellOff : Bell;
                    return (
                      <li
                        key={dose.id}
                        className="grid min-w-0 gap-3 py-4 lg:grid-cols-[minmax(10rem,1fr)_minmax(12rem,1.4fr)_auto] lg:items-start"
                      >
                        <div className="min-w-0 [overflow-wrap:anywhere]">
                          <h4 className="font-semibold">{dose.dose_label}</h4>
                          <p className="mt-1 text-sm text-muted-foreground">
                            Due at {dose.age_days}{' '}
                            {dose.age_days === 1 ? 'day' : 'days'} old
                          </p>
                        </div>
                        <div className="flex min-w-0 items-start gap-2 text-sm">
                          <ReminderIcon
                            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 [overflow-wrap:anywhere]">
                            <p
                              className={
                                reminderDays === null
                                  ? 'text-muted-foreground'
                                  : 'font-medium'
                              }
                            >
                              {reminderDays === null
                                ? 'Reminder off'
                                : reminderDays === 0
                                  ? 'On the due date'
                                  : `${reminderDays} ${reminderDays === 1 ? 'day' : 'days'} before due`}
                            </p>
                            {reminderDays !== null && (
                              <p className="mt-1 text-muted-foreground">
                                {recipients
                                  .map((id) => {
                                    const profile = profilesById.get(id);
                                    const name = profile?.display_name || id;
                                    return profile?.is_active === false
                                      ? `${name} (inactive)`
                                      : name;
                                  })
                                  .join(', ')}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="grid justify-items-start gap-1 lg:justify-items-end">
                          <WorkspaceOverlay
                            title={`Reminder for ${dose.dose_label}`}
                            trigger={
                              reminderDays === null
                                ? 'Set reminder'
                                : 'Edit reminder'
                            }
                          >
                            <p className="text-sm text-muted-foreground">
                              {vaccine.name} · Due at {dose.age_days}{' '}
                              {dose.age_days === 1 ? 'day' : 'days'} old
                            </p>
                            <VaccineReminderForm
                              scheduleId={dose.id}
                              days={reminderDays}
                              profiles={profiles.data}
                              recipients={recipients}
                            />
                          </WorkspaceOverlay>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </AdminPanel>
          );
        })}
      </section>
    </>
  );
}
