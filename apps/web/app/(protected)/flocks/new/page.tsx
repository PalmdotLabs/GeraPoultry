import { flockBatchCodeFromUuid } from '@poultry/domain';
import {
  SetupRequired,
  WorkspaceAction,
} from '@/components/admin/workspace-actions';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { CircleAlert } from 'lucide-react';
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
import { AdministrativeHttpError } from '@/lib/server/admin-api';
import { listFarmSetup } from '@/lib/server/farm-lists';
import type { AuthenticatedSession } from '@/lib/server/session-context';

export const metadata: Metadata = { title: 'Register flock' };

export default function RegisterFlockPage({
  searchParams,
}: {
  searchParams: Promise<{ purchase?: string }>;
}) {
  return (
    <div className="@container mx-auto w-full min-w-0 max-w-[1230px]">
      <FlockPageHeading register />
      <Suspense fallback={<FlockLoading label="Loading breeds and sheds" />}>
        <Registration searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Registration({
  searchParams,
}: {
  searchParams: Promise<{ purchase?: string }>;
}) {
  const purchaseRequired = (await searchParams).purchase === 'chicks';
  const access = await getAdminAccess(
    'flocks.create',
    purchaseRequired ? '/flocks/new?purchase=chicks' : '/flocks/new',
  );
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
  if ((!breeds.length && !canManageSetup) || !sheds.length) {
    return (
      <SetupRequired
        canManage={canManageSetup}
        links={[
          ...(!breeds.length
            ? [{ href: '/farm-setup/breeds', label: 'Manage breeds' }]
            : []),
          ...(!sheds.length
            ? [{ href: '/farm-setup/sheds', label: 'Manage sheds' }]
            : []),
        ]}
      >
        Add a breed and a shed before registering a flock.
      </SetupRequired>
    );
  }

  if (purchaseRequired) {
    if (!suppliers)
      return (
        <SetupRequired canManage={false} links={[]}>
          This account cannot record chick purchases.
        </SetupRequired>
      );
    const purchaseSuppliers = await suppliers;
    if (!purchaseSuppliers)
      return (
        <FlockRetry
          title="Could not load suppliers"
          message="Retry to record the chick purchase."
        />
      );
    if (!purchaseSuppliers.length)
      return (
        <SetupRequired
          canManage={canManageSetup}
          links={[{ href: '/settings/suppliers', label: 'Manage suppliers' }]}
        >
          Add a supplier before registering a flock with a purchase.
        </SetupRequired>
      );
    return (
      <>
        <div className="my-3">
          <WorkspaceAction href="/chick-purchases">
            Back to chick purchases
          </WorkspaceAction>
        </div>
        <FlockArrivalForm
          initialBatchCode={flockBatchCodeFromUuid(crypto.randomUUID())}
          breeds={breeds}
          canManageSetup={canManageSetup}
          sheds={sheds}
          canReadFlock={session.permissions.includes('flocks.read')}
          canSetStage={session.permissions.includes('flocks.stage.create')}
          purchaseRequired
        >
          <FlockPurchaseFields suppliers={purchaseSuppliers} required />
        </FlockArrivalForm>
      </>
    );
  }

  return (
    <FlockArrivalForm
      initialBatchCode={flockBatchCodeFromUuid(crypto.randomUUID())}
      breeds={breeds}
      canManageSetup={canManageSetup}
      sheds={sheds}
      canReadFlock={session.permissions.includes('flocks.read')}
      canSetStage={session.permissions.includes('flocks.stage.create')}
    >
      {suppliers && (
        <Suspense
          fallback={<FlockLoading label="Loading chick purchase options" />}
        >
          <ChickPurchaseSuppliers
            suppliers={suppliers}
            canManage={canManageSetup}
          />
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
  canManage,
}: {
  canManage: boolean;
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
      <SetupRequired
        canManage={canManage}
        links={[{ href: '/settings/suppliers', label: 'Manage suppliers' }]}
      >
        Add a supplier to include a chick purchase with this arrival.
      </SetupRequired>
    );
  return <FlockPurchaseFields suppliers={data} />;
}
