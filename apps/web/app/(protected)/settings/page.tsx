import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { SettingsDirectory } from '@/components/admin/settings-directory';
import { AdminPanel } from '@/components/admin/admin-panel';
import { FarmListRetry } from '@/components/admin/farm-list-controls';
import { EggStockSettingsForm } from '@/components/admin/egg-stock-forms';
import { Suspense } from 'react';
import type { AuthenticatedSession } from '@/lib/server/session-context';
import { getCookieSession } from '@/lib/server/session-context';

export const metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=%2Fsettings');
  if (access.status !== 'authenticated') return <AdminForbiddenState />;
  return (
    <>
      <SettingsDirectory session={access.session} />
      {access.session.roles.some(({ code }) => code === 'admin') && (
        <AdminPanel
          id="egg-stock-rules"
          className="max-w-2xl scroll-mt-6"
          aria-labelledby="egg-stock-rules-heading"
        >
          <h2 id="egg-stock-rules-heading" className="text-lg font-semibold">
            Egg stock rules
          </h2>
          <Suspense fallback={<p role="status">Loading egg stock rules…</p>}>
            <EggStockRules db={access.supabase} />
          </Suspense>
        </AdminPanel>
      )}
    </>
  );
}

async function EggStockRules({ db }: { db: AuthenticatedSession['supabase'] }) {
  const { data, error } = await db
    .from('egg_stock_settings')
    .select('include_dirty')
    .single();
  return error ? (
    <FarmListRetry
      title="Could not load egg stock rules"
      message="Try again."
    />
  ) : (
    <EggStockSettingsForm includeDirty={data.include_dirty} />
  );
}
