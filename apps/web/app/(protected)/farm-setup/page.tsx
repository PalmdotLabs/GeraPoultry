import { AdminForbiddenState } from '@/components/admin/admin-states';
import { DestinationCard } from '@/components/admin/destination-card';
import { Bird, Egg, Snowflake, Warehouse } from 'lucide-react';
import { PageHeader } from '@/components/admin/page-header';
import { getAdminAccess } from '@/components/admin/server-access';
import { WorkspaceAction } from '@/components/admin/workspace-actions';

export const metadata = { title: 'Farm setup' };

export default async function FarmSetupPage() {
  const access = await getAdminAccess('farm.setup.read', '/farm-setup');
  if (access.status !== 'allowed')
    return <AdminForbiddenState permission="farm.setup.read" />;
  const canSeeGrades = access.session.permissions.some(
    (code) =>
      code === 'eggs.collection.create' || code === 'eggs.collection.read',
  );
  const canManageLocations = access.session.roles.some(
    ({ code }) => code === 'admin',
  );
  return (
    <>
      <PageHeader
        title="Farm setup"
        description="Manage the lists used in flock placement and egg inventory."
        actions={
          <WorkspaceAction href="/settings">Back to settings</WorkspaceAction>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[
          {
            kind: 'sheds',
            icon: Warehouse,
            title: 'Sheds',
            description: 'Locations for flocks and daily records.',
          },
          {
            kind: 'breeds',
            icon: Bird,
            title: 'Breeds',
            description: 'Breeds available when registering a flock.',
          },
          ...(canSeeGrades
            ? [
                {
                  kind: 'egg-grades',
                  icon: Egg,
                  tone: 'gold',
                  title: 'Egg grades',
                  description: 'Grades for egg collection and stock.',
                },
              ]
            : []),
          ...(canManageLocations
            ? [
                {
                  kind: 'cold-storage-locations',
                  icon: Snowflake,
                  tone: 'blue',
                  title: 'Cold storage locations',
                  description:
                    'Third-party facilities that hold the farm’s eggs.',
                },
              ]
            : []),
        ].map(({ kind, ...destination }) => (
          <DestinationCard
            key={kind}
            href={`/farm-setup/${kind}`}
            {...destination}
          />
        ))}
      </div>
    </>
  );
}
