import Link from 'next/link';
import { Suspense } from 'react';
import type { AuthenticatedSession } from '@/lib/server/session-context';
import { readAdminData } from '@/lib/server/admin-read';
import { listFarmSetup } from '@/lib/server/farm-lists';
import { AdminLoadingState } from '@/components/admin/admin-states';
import { notFound } from 'next/navigation';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { FarmSetupPanel } from '@/components/admin/farm-setup-screen';
import { PageHeader } from '@/components/admin/page-header';
import { getAdminAccess } from '@/components/admin/server-access';

async function SetupPanel({
  kind,
  supabase,
  canCreate,
  adding,
}: {
  kind: 'sheds' | 'breeds' | 'egg-grades';
  supabase: AuthenticatedSession['supabase'];
  canCreate: boolean;
  adding: boolean;
}) {
  const result = await readAdminData(
    () => listFarmSetup(supabase, kind === 'egg-grades' ? 'egg_grades' : kind),
    'Try loading these records again.',
  );
  return (
    <FarmSetupPanel
      kind={kind}
      canCreate={canCreate}
      result={result}
      adding={adding}
    />
  );
}

export default async function FarmSetupListPage({
  params,
  searchParams,
}: {
  params: Promise<{ kind: string }>;
  searchParams: Promise<{ entry?: string }>;
}) {
  const [{ kind }, query] = await Promise.all([params, searchParams]);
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
  const adding = canCreate && query.entry === 'new';
  return (
    <>
      {kind === 'sheds' && (
        <nav
          aria-label="Breadcrumb"
          className="mb-2 text-sm text-muted-foreground"
        >
          <Link href="/farm-setup" className="text-primary hover:underline">
            Farm setup
          </Link>
          {' / '}
          {adding ? (
            <Link href={href} className="text-primary hover:underline">
              Shed setup
            </Link>
          ) : (
            'Shed setup'
          )}
        </nav>
      )}
      <PageHeader
        title={adding ? action : title}
        description={
          adding
            ? 'Enter the name that should appear in farm records.'
            : kind === 'sheds'
              ? 'Manage which sheds are available when recording farm activity.'
              : 'Names available in farm records.'
        }
        actions={
          <>
            {kind === 'sheds' ? (
              !adding && (
                <WorkspaceAction href="/sheds">
                  View shed occupancy
                </WorkspaceAction>
              )
            ) : (
              <WorkspaceAction href={adding ? href : '/farm-setup'}>
                {adding
                  ? `Back to ${title.toLowerCase()}`
                  : 'Back to farm setup'}
              </WorkspaceAction>
            )}
            {!adding && canCreate && (
              <WorkspaceAction href={`${href}?entry=new`} primary>
                {action}
              </WorkspaceAction>
            )}
          </>
        }
      />
      <Suspense
        fallback={
          <AdminLoadingState
            title={`Loading ${kind === 'sheds' ? 'sheds' : title.toLowerCase()}`}
          />
        }
      >
        <SetupPanel
          kind={kind}
          canCreate={canCreate}
          supabase={access.supabase}
          adding={adding}
        />
      </Suspense>
    </>
  );
}
