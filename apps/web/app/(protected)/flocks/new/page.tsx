import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CircleAlert, Warehouse } from 'lucide-react';
import {
  FlockArrivalForm,
  FlockPurchaseFields,
} from '@/components/admin/flock-arrival-form';
import { FlockRetry } from '@/components/admin/flock-retry';
import {
  FlockLoading,
  FlockPageHeading,
} from '@/components/admin/flock-workspace';
import { getAdminAccess } from '@/components/admin/server-access';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { AdministrativeHttpError } from '@/lib/server/admin-api';
import { listFarmSetup } from '@/lib/server/farm-lists';
import type { AuthenticatedSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Register flock' };

export default function RegisterFlockPage() {
  return (
    <div className="@container mx-auto w-full min-w-0 max-w-[1230px] [&_[data-slot=native-select-wrapper]]:w-full">
      <FlockPageHeading register />
      <Suspense fallback={<FlockLoading label="Loading breeds and sheds" />}>
        <Registration />
      </Suspense>
    </div>
  );
}

async function Registration() {
  const access = await getAdminAccess('flocks.create', '/flocks/new');
  if (access.status === 'forbidden')
    return <RegistrationAccessRequired permission="flocks.create" />;
  const { supabase, session } = access;
  if (!session.permissions.includes('farm.setup.read'))
    return <RegistrationAccessRequired permission="farm.setup.read" />;

  const canManageSetup = session.roles.some(({ code }) => code === 'admin');
  const suppliers = session.permissions.includes('purchases.create')
    ? readSuppliers(supabase)
    : undefined;
  let setup;
  try {
    setup = await Promise.all([
      listFarmSetup(supabase, 'breeds'),
      listFarmSetup(supabase, 'sheds'),
    ]);
  } catch (error) {
    if (error instanceof AdministrativeHttpError && error.status === 403)
      return <RegistrationAccessRequired permission="farm.setup.read" />;
    return (
      <FlockRetry
        title="Could not load breeds and sheds"
        message="Reload farm setup to continue."
      />
    );
  }

  const [breeds, sheds] = setup;
  if (!breeds.length || !sheds.length) {
    return (
      <Card>
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Warehouse aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Farm setup needed</EmptyTitle>
            <EmptyDescription>
              {canManageSetup
                ? 'Add at least one breed and one shed before registering a flock.'
                : 'Ask an administrator to add a breed and a shed before registering a flock.'}
            </EmptyDescription>
          </EmptyHeader>
          {canManageSetup && (
            <Button asChild>
              <Link href="/farm-setup">Go to farm setup</Link>
            </Button>
          )}
        </Empty>
      </Card>
    );
  }

  return (
    <FlockArrivalForm breeds={breeds} sheds={sheds}>
      {suppliers && (
        <Suspense
          fallback={<FlockLoading label="Loading chick purchase options" />}
        >
          <ChickPurchaseSuppliers suppliers={suppliers} />
        </Suspense>
      )}
    </FlockArrivalForm>
  );
}

function RegistrationAccessRequired({
  permission,
}: {
  permission: 'flocks.create' | 'farm.setup.read';
}) {
  return (
    <Alert role="alert">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>Registration access required</AlertTitle>
      <AlertDescription>
        Ask an administrator to grant your account the {permission} permission.
      </AlertDescription>
    </Alert>
  );
}

async function readSuppliers(supabase: AuthenticatedSession['supabase']) {
  try {
    const { data, error } = await supabase
      .from('suppliers')
      .select('id,name')
      .order('name');
    return error ? null : data;
  } catch {
    return null;
  }
}

async function ChickPurchaseSuppliers({
  suppliers,
}: {
  suppliers: ReturnType<typeof readSuppliers>;
}) {
  const data = await suppliers;
  if (!data)
    return (
      <FlockRetry
        title="Could not load suppliers"
        message="Retry to add chick purchase details."
      />
    );
  if (data.length === 0)
    return (
      <Alert>
        <CircleAlert aria-hidden="true" />
        <AlertTitle>Chick purchase</AlertTitle>
        <AlertDescription>
          Add a supplier before recording purchase details.
        </AlertDescription>
      </Alert>
    );
  return <FlockPurchaseFields suppliers={data} />;
}
