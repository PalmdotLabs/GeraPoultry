import { AdminForbiddenState } from '@/components/admin/admin-states';
import { ColdStorageLocationForm } from '@/components/admin/egg-stock-forms';
import { EmptyRecords } from '@/components/admin/empty-records';
import { AdminPanel } from '@/components/admin/admin-panel';
import { PageHeader } from '@/components/admin/page-header';
import { getAdminAccess } from '@/components/admin/server-access';
import { WorkspaceAction } from '@/components/admin/workspace-actions';
import { EggRecordsUnavailable } from '@/components/admin/egg-record-panel';

export const metadata = { title: 'Cold storage locations' };

export default async function ColdStorageLocationsPage() {
  const access = await getAdminAccess(
    'farm.setup.read',
    '/farm-setup/cold-storage-locations',
  );
  if (
    access.status !== 'allowed' ||
    !access.session.roles.some(({ code }) => code === 'admin')
  )
    return <AdminForbiddenState />;

  const { data, error } = await access.supabase
    .from('cold_storage_locations')
    .select('id,name,is_active')
    .order('name')
    .order('id');
  return (
    <>
      <PageHeader
        title="Cold storage locations"
        description="Manage the third-party facilities that hold the farm’s eggs."
        actions={
          <WorkspaceAction href="/farm-setup">
            Back to farm setup
          </WorkspaceAction>
        }
      />
      <AdminPanel>
        <h2 className="mb-4 text-lg font-semibold">Add a location</h2>
        <ColdStorageLocationForm />
      </AdminPanel>
      <AdminPanel>
        <h2 className="mb-4 text-lg font-semibold">Configured locations</h2>
        {error ? (
          <EggRecordsUnavailable />
        ) : data.length ? (
          <ul className="grid gap-4">
            {data.map((location) => (
              <li key={location.id} className="rounded-lg border p-4">
                <h3 className="mb-3 break-words text-sm font-semibold">
                  {location.name}
                </h3>
                <ColdStorageLocationForm
                  key={JSON.stringify([location.name, location.is_active])}
                  location={location}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyRecords>No cold storage locations configured.</EmptyRecords>
        )}
      </AdminPanel>
    </>
  );
}
