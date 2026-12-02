import { Button } from '@/components/ui/button';
import { AdminPanel } from '@/components/admin/admin-panel';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { VaccinationForm } from '@/components/admin/flock-health-form';
import { PageHeader } from '@/components/admin/page-header';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Shed vaccinations' };

export default async function ShedVaccinationsPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated')
    redirect('/login?next=%2Fflocks%2Fshed-vaccinations');
  const header = (
    <PageHeader
      title="Shed vaccinations"
      description="Record a vaccination against a shed."
      actions={
        <Button asChild variant="outline"><Link  href="/flocks">
          Back to flocks
        </Link></Button>
      }
    />
  );
  if (
    access.status === 'forbidden' ||
    !access.session.permissions.includes('flocks.read') ||
    !access.session.permissions.includes('farm.setup.read')
  ) {
    return (
      <>
        {header}
        <AdminForbiddenState />
      </>
    );
  }

  const { supabase, session } = access;
  const [vaccines, sheds, history] = await Promise.all([
    supabase.from('vaccines').select('id,name').order('name'),
    supabase.from('sheds').select('id,name').order('name'),
    supabase
      .from('vaccinations')
      .select('id,shed_id,vaccine_id,vaccination_date,remarks')
      .is('flock_id', null)
      .order('vaccination_date', { ascending: false })
      .order('id')
      .limit(50),
  ]);
  if (vaccines.error || sheds.error || history.error) {
    return (
      <>
        {header}
        <p role="alert">
          Could not load shed vaccinations. Reload to try again.
        </p>
      </>
    );
  }
  const vaccineNames = new Map(vaccines.data.map(({ id, name }) => [id, name]));
  const shedNames = new Map(sheds.data.map(({ id, name }) => [id, name]));
  return (
    <>
      {header}
      <div className="grid min-w-0 gap-4">
        {session.permissions.includes('flocks.vaccination.create') && (
          <AdminPanel >
            <h2 className="text-lg font-semibold tracking-tight">Record a vaccination</h2>
            {vaccines.data.length && sheds.data.length ? (
              <VaccinationForm vaccines={vaccines.data} sheds={sheds.data} />
            ) : (
              <p>
                Set up at least one vaccine and one shed to record a
                vaccination.
              </p>
            )}
          </AdminPanel>
        )}
        <AdminPanel >
          <h2 className="text-lg font-semibold tracking-tight">Recent shed vaccinations</h2>
          {history.data.length === 0 ? (
            <p>No shed-only vaccinations recorded.</p>
          ) : (
            <ul>
              {history.data.map((entry) => (
                <li key={entry.id}>
                  {vaccineNames.get(entry.vaccine_id)} ·{' '}
                  {entry.shed_id && shedNames.get(entry.shed_id)} ·{' '}
                  {entry.vaccination_date}
                  {entry.remarks && ` · ${entry.remarks}`}
                </li>
              ))}
            </ul>
          )}
        </AdminPanel>
      </div>
    </>
  );
}
