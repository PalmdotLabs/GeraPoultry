import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Settings2, Syringe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getAdminAccess } from '@/components/admin/server-access';
import { FlockListScreen } from '@/components/admin/flock-list-screen';
import {
  FlockLoading,
  FlockPageHeading,
} from '@/components/admin/flock-workspace';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { RegisterFlockLink } from '@/components/admin/flock-register-link';
import { farmListPage } from '@/lib/server/farm-lists';

export const metadata: Metadata = { title: 'Flocks' };

export default async function FlocksPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const [params, access] = await Promise.all([
    searchParams,
    getAdminAccess(['flocks.read', 'flocks.create'], '/flocks'),
  ]);

  if (access.status === 'forbidden') {
    return (
      <div className="@container mx-auto w-full min-w-0 max-w-[1230px] [&_[data-slot=native-select-wrapper]]:w-full">
        <FlockPageHeading />
        <Alert>
          <AlertTitle>Flock access required</AlertTitle>
          <AlertDescription>
            Ask an administrator for permission to view or register flocks.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const { permissions, roles } = access.session;
  const canRead = permissions.includes('flocks.read');
  const canCreate = permissions.includes('flocks.create');
  const canReadSetup = permissions.includes('farm.setup.read');
  const canRegister = canCreate && canReadSetup;
  const canManageVaccinations = roles.some(({ code }) => code === 'admin');
  const page = farmListPage(params.page);

  return (
    <div className="@container mx-auto grid w-full min-w-0 max-w-[1230px] gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4 [&>header]:border-0 [&>header]:pb-0">
        <FlockPageHeading />
        {canRegister && <RegisterFlockLink />}
      </div>

      {canCreate && !canReadSetup && (
        <Alert>
          <AlertTitle>Farm setup access required</AlertTitle>
          <AlertDescription>
            Registering flocks requires access to shed and breed setup.
          </AlertDescription>
        </Alert>
      )}

      {canRead ? (
        <Suspense key={page} fallback={<FlockLoading label="Loading flocks" />}>
          <FlockListScreen
            supabase={access.supabase}
            canReadSetup={canReadSetup}
            canRegister={canRegister}
            page={page}
          />
        </Suspense>
      ) : (
        <Alert>
          <AlertTitle>Flock read access required</AlertTitle>
          <AlertDescription>
            Ask an administrator for permission to view arrivals.
          </AlertDescription>
        </Alert>
      )}
      {((canRead && canReadSetup) || canManageVaccinations) && (
        <Card className="gap-3 rounded-2xl py-5">
          <CardHeader className="px-5">
            <CardTitle role="heading" aria-level={2}>
              Vaccination
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2 px-5">
            {canRead && canReadSetup && (
              <Button asChild variant="outline" size="sm">
                <Link href="/flocks/shed-vaccinations">
                  <Syringe aria-hidden="true" /> Shed vaccinations
                </Link>
              </Button>
            )}
            {canManageVaccinations && (
              <Button asChild variant="outline" size="sm">
                <Link href="/settings/vaccinations">
                  <Settings2 aria-hidden="true" /> Vaccination settings
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
