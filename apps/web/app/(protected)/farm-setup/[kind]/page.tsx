import Link from 'next/link';
import { Suspense } from 'react';
import type { AuthenticatedSession } from '@/lib/server/session-context';
import { readAdminData } from '@/lib/server/admin-read';
import { listFarmSetup } from '@/lib/server/farm-lists';
import { AdminLoadingState } from '@/components/admin/admin-states';
import { notFound } from 'next/navigation';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { WorkspaceOverlay } from '@/components/admin/workspace-overlay';
import {
  AddFarmSetupRecord,
  FarmSetupPanel,
} from '@/components/admin/farm-setup-screen';
import { PageHeader } from '@/components/admin/page-header';
import { getAdminAccess } from '@/components/admin/server-access';

async function SetupPanel({
  kind,
  supabase,
}: {
  kind: 'sheds' | 'breeds' | 'egg-grades';
  supabase: AuthenticatedSession['supabase'];
}) {
  const result = await readAdminData(
    () => listFarmSetup(supabase, kind === 'egg-grades' ? 'egg_grades' : kind),
    'Try loading these records again.',
  );
  return <FarmSetupPanel kind={kind} result={result} />;
}

export default async function FarmSetupListPage({
  params,
}: {
  params: Promise<{ kind: string }>;
}) {
  const { kind } = await params;
  if (kind !== 'sheds' && kind !== 'breeds' && kind !== 'egg-grades')
    notFound();
  const href = `/farm-setup/${kind}`;
  const access = await getAdminAccess('farm.setup.read', href);
  if (
    access.status !== 'allowed' ||
    (kind === 'egg-grades' &&
      !access.session.permissions.some(
        (code) =>
          code === 'eggs.collection.create' || code === 'eggs.collection.read',
      ))
  )
    return <AdminForbiddenState permission="farm.setup.read" />;
  const { title, action } = {
    sheds: { title: 'Shed setup', action: 'Add shed' },
    breeds: { title: 'Breeds', action: 'Add breed' },
    'egg-grades': { title: 'Egg grades', action: 'Add egg grade' },
  }[kind];
  const canCreate = access.session.roles.some(({ code }) => code === 'admin');
  return (
    <>
      <Link href="/farm-setup" className="text-sm text-primary hover:underline">
        Farm setup
      </Link>
      <PageHeader
        title={title}
        description={
          kind === 'sheds'
            ? 'Manage which sheds are available when recording farm activity.'
            : 'Names available in farm records.'
        }
        actions={
          <>
            {kind === 'sheds' && (
              <WorkspaceAction href="/sheds">
                View shed occupancy
              </WorkspaceAction>
            )}
            {canCreate && (
              <WorkspaceOverlay
                title={action}
                trigger={action}
                primary
                entryHref={`${href}?entry=new`}
                closeHref={href}
              >
                <AddFarmSetupRecord kind={kind} />
              </WorkspaceOverlay>
            )}
          </>
        }
      />
      <Suspense
        fallback={
          <AdminLoadingState title={`Loading ${title.toLowerCase()}`} />
        }
      >
        <SetupPanel kind={kind} supabase={access.supabase} />
      </Suspense>
    </>
  );
}
