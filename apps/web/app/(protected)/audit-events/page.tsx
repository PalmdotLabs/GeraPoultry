import { farmListPage } from '@/lib/server/farm-lists';
import { readAdminData } from '@/lib/server/admin-read';
import { listAdministrativeAuditEvents } from '@/lib/server/admin-audit';
import type { Metadata } from 'next';
import { AuditEventsScreen } from '@/components/admin/audit-events-screen';
import { PageHeader } from '@/components/admin/page-header';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { getAdminAccess } from '@/components/admin/server-access';

export const metadata: Metadata = { title: 'Audit events' };

export default async function AuditEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const access = await getAdminAccess('audit.read', '/audit-events');

  if (access.status === 'forbidden') {
    return (
      <>
        <PageHeader
          title="Audit events"
          description="Inspect read-only server-recorded administration events and JSON metadata."
        />
        <AdminForbiddenState permission="audit.read" />
      </>
    );
  }

  const page = farmListPage((await searchParams).page);
  const result = await readAdminData(
    () => listAdministrativeAuditEvents(access.supabase, page, 50),
    'Try loading this list again.',
  );
  const ids = [
    ...new Set(
      result.data?.events.flatMap((e) => (e.actorId ? [e.actorId] : [])) ?? [],
    ),
  ];
  const actors = ids.length
    ? await access.supabase
        .from('profiles')
        .select('id,display_name')
        .in('id', ids)
    : null;
  const names = Object.fromEntries(
    (actors?.data ?? []).map((p) => [p.id, p.display_name]),
  );
  return <AuditEventsScreen names={names} result={result} page={page} />;
}
