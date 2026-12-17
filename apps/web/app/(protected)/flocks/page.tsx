import { ReportDownload } from '@/components/admin/report-download';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ClipboardList, Settings2, Syringe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/admin/page-header';
import { getAdminAccess } from '@/components/admin/server-access';
import { FlockListScreen } from '@/components/admin/flock-list-screen';
import { FlockLoading } from '@/components/admin/flock-workspace';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { RegisterFlockLink } from '@/components/admin/flock-register-link';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import { farmListPage } from '@/lib/server/farm-lists';
import {
  flockHref,
  flockViewTitle,
  flockViews,
  resolveFlockView,
} from '@/lib/flock-overview';
import { currentFarmDate } from '@/lib/server/report-date';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Flocks' };

export default async function FlocksPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string | string[];
    view?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const view = resolveFlockView(params.view);
  const page = farmListPage(params.page);
  const access = await getAdminAccess(
    ['flocks.read', 'flocks.create'],
    flockHref(view, page),
  );

  if (access.status === 'forbidden') {
    return (
      <div className="mx-auto grid w-full min-w-0 max-w-[1230px] gap-4">
        <PageHeader
          title="Flocks"
          description="Review bird operations across every flock."
        />
        <AdminForbiddenState />
      </div>
    );
  }

  const { permissions, roles } = access.session;
  const canRead = permissions.includes('flocks.read');
  const canCreate = permissions.includes('flocks.create');
  const canReadSetup = permissions.includes('farm.setup.read');
  const canRegister = canCreate && canReadSetup;
  const canManageVaccinations = roles.some(({ code }) => code === 'admin');
  const today = currentFarmDate();

  return (
    <div className="@container mx-auto grid w-full min-w-0 max-w-[1230px] gap-5">
      <PageHeader
        title="Flocks"
        description="Review live birds, shed allocations, and flock history by arrival status."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canRead && <ReportDownload path="/flocks" filters={{ view }} />}
            {canRead && canReadSetup && (
              <>
                <Button asChild variant="outline" size="sm">
                  <Link href="/flocks/shed-vaccinations">
                    <Syringe aria-hidden="true" /> Shed vaccinations
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href="/reports/flock-mortality">
                    <ClipboardList aria-hidden="true" /> Mortality report
                  </Link>
                </Button>
              </>
            )}
            {canManageVaccinations && (
              <Button asChild variant="outline" size="sm">
                <Link href="/settings/vaccinations">
                  <Settings2 aria-hidden="true" /> Vaccination settings
                </Link>
              </Button>
            )}
            {canRegister && <RegisterFlockLink />}
          </div>
        }
      />

      {canCreate && !canReadSetup && (
        <Alert>
          <AlertTitle>Farm setup access required</AlertTitle>
          <AlertDescription>
            Registering flocks requires access to shed and breed setup.
          </AlertDescription>
        </Alert>
      )}

      {canRead ? (
        <>
          <nav
            aria-label="Flock views"
            className="flex flex-wrap gap-x-5 gap-y-1 border-b"
          >
            {flockViews.map((option) => (
              <Link
                key={option}
                href={flockHref(option)}
                aria-current={view === option ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center border-b-2 px-0.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring',
                  view === option
                    ? 'border-primary font-semibold text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {flockViewTitle(option)}
              </Link>
            ))}
          </nav>
          <Suspense
            key={`${view}:${page}`}
            fallback={
              <FlockLoading
                label={`Loading ${flockViewTitle(view).toLowerCase()}`}
              />
            }
          >
            <FlockListScreen
              supabase={access.supabase}
              canReadSetup={canReadSetup}
              canRegister={canRegister}
              canReadHenDay={permissions.includes('eggs.collection.read')}
              canRecordMortality={permissions.includes(
                'flocks.mortality.create',
              )}
              canRecordMovement={
                canReadSetup && permissions.includes('flocks.movement.create')
              }
              canRecordStage={permissions.includes('flocks.stage.create')}
              canRecordVaccination={permissions.includes(
                'flocks.vaccination.create',
              )}
              view={view}
              today={today}
              page={page}
            />
          </Suspense>
        </>
      ) : (
        <AdminForbiddenState permission="flocks.read" />
      )}
    </div>
  );
}
