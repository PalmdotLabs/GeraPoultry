import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { PageHeader } from './page-header';
import { WorkspaceAction } from './workspace-actions';

const sections = [
  { id: 'mortality', label: 'Counts and mortality' },
  { id: 'movements', label: 'Shed movements' },
  { id: 'hen-day', label: 'Hen-day production' },
  { id: 'health', label: 'Health and vaccinations' },
] as const;

export function FlockRecordHeading({
  flockId,
  batch,
  section,
  canReadHenDay,
}: {
  flockId: string;
  batch: string;
  section: (typeof sections)[number]['id'];
  canReadHenDay: boolean;
}) {
  const context = {
    mortality: 'Review live bird counts and record losses by shed.',
    movements: 'Review transfers between sheds.',
    'hen-day': 'Review production by shed and date.',
    health: 'Review flock stages and vaccinations.',
  };
  return (
    <>
      <PageHeader
        title={`Batch ${batch}`}
        description={context[section]}
        actions={<WorkspaceAction href="/flocks">All flocks</WorkspaceAction>}
      />
      <nav aria-label="Flock records" className="flex flex-wrap gap-2">
        {sections
          .filter(({ id }) => id !== 'hen-day' || canReadHenDay)
          .map(({ id, label }) => (
            <Button
              key={id}
              asChild
              variant={section === id ? 'default' : 'outline'}
            >
              <Link
                href={`/flocks/${flockId}/${id}`}
                aria-current={section === id ? 'page' : undefined}
              >
                {label}
              </Link>
            </Button>
          ))}
      </nav>
    </>
  );
}
