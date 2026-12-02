import { AdminForbiddenState } from '@/components/admin/admin-states';
import { AdminPanel } from '@/components/admin/admin-panel';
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
  return (
    <>
      <PageHeader
        title="Farm setup"
        description="Manage the lists used in flock placement and egg recording."
        actions={
          <WorkspaceAction href="/settings">Back to settings</WorkspaceAction>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[
          {
            kind: 'sheds',
            title: 'Sheds',
            description: 'Locations for flocks and daily records.',
          },
          {
            kind: 'breeds',
            title: 'Breeds',
            description: 'Breeds available when registering a flock.',
          },
          ...(canSeeGrades
            ? [
                {
                  kind: 'egg-grades',
                  title: 'Egg grades',
                  description: 'Grades for egg collection and stock.',
                },
              ]
            : []),
        ].map(({ kind, title, description }) => (
          <AdminPanel key={kind}>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="text-sm text-muted-foreground">{description}</p>
            <div>
              <WorkspaceAction href={`/farm-setup/${kind}`}>
                View {title.toLowerCase()}
              </WorkspaceAction>
            </div>
          </AdminPanel>
        ))}
      </div>
    </>
  );
}
