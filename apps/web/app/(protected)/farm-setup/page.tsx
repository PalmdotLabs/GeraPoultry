import { Suspense } from 'react';
import type { AuthenticatedSession } from '@/lib/server/session-context';
import { readAdminData } from '@/lib/server/admin-read';
import { listFarmSetup } from '@/lib/server/farm-lists';
import { AdminLoadingState } from '@/components/admin/admin-states';
import type { Metadata } from 'next';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { FarmSetupPanel } from '@/components/admin/farm-setup-screen';
import { PageHeader } from '@/components/admin/page-header';
import { getAdminAccess } from '@/components/admin/server-access';

async function SetupPanel({
  kind,
  supabase,
  canCreate,
}: {
  kind: 'sheds' | 'breeds' | 'egg-grades';
  supabase: AuthenticatedSession['supabase'];
  canCreate: boolean;
}) {
  const result = await readAdminData(
    () => listFarmSetup(supabase, kind === 'egg-grades' ? 'egg_grades' : kind),
    'Try loading these records again.',
  );
  return <FarmSetupPanel kind={kind} canCreate={canCreate} result={result} />;
}

export const metadata: Metadata = { title: 'Farm setup' };

export default async function FarmSetupPage() {
  const access = await getAdminAccess('farm.setup.read', '/farm-setup');

  return (
    <>
      <PageHeader
        title="Farm setup"
        description="Manage sheds, breeds, and egg grades used in farm records."
      />
      {access.status === 'allowed' ? (
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
          {(['sheds', 'breeds', 'egg-grades'] as const)
            .filter(
              (kind) =>
                kind !== 'egg-grades' ||
                access.session.permissions.some(
                  (code) =>
                    code === 'eggs.collection.create' ||
                    code === 'eggs.collection.read',
                ),
            )
            .map((kind) => (
              <Suspense
                key={kind}
                fallback={
                  <AdminLoadingState
                    title={`Loading ${kind.replace('-', ' ')}`}
                  />
                }
              >
                <SetupPanel
                  kind={kind}
                  supabase={access.supabase}
                  canCreate={access.session.roles.some(
                    ({ code }) => code === 'admin',
                  )}
                />
              </Suspense>
            ))}
        </div>
      ) : (
        <AdminForbiddenState permission="farm.setup.read" />
      )}
    </>
  );
}
