import { ReportDownload } from '@/components/admin/report-download';
import Link from 'next/link';
import { cn } from '@/lib/utils';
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
  canReadMortality = false,
  description,
}: {
  flockId: string;
  batch: string;
  section: (typeof sections)[number]['id'];
  canReadHenDay: boolean;
  canReadMortality?: boolean;
  description?: string;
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
        description={description ?? context[section]}
        actions={
          <>
            {section === 'mortality' && (
              <ReportDownload
                allowRange={canReadMortality}
                path="/flocks"
                filters={{ flock: flockId }}
              />
            )}
            <WorkspaceAction href="/flocks">All flocks</WorkspaceAction>
          </>
        }
      />
      <nav
        aria-label="Flock records"
        className="flex flex-wrap gap-x-5 gap-y-0.5 border-b"
      >
        {sections
          .filter(({ id }) => id !== 'hen-day' || canReadHenDay)
          .map(({ id, label }) => (
            <Link
              key={id}
              href={`/flocks/${flockId}/${id}`}
              aria-current={section === id ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-11 items-center border-b-2 px-0.5 text-sm font-medium focus-visible:outline-ring',
                section === id
                  ? 'border-primary font-semibold text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
            </Link>
          ))}
      </nav>
    </>
  );
}
