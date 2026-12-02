import { EmptyRecords } from '@/components/admin/empty-records';
import { SetupRequired, WorkspaceAction } from './workspace-actions';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  EggRecordPanel,
  EggRecordsUnavailable,
} from '@/components/admin/egg-record-panel';
import {
  EggPurchaseForm,
  EggStorageForm,
} from '@/components/admin/egg-stock-forms';
import { PageHeader } from '@/components/admin/page-header';
import { currentFarmDate } from '@/lib/server/report-date';
import {
  getCookieSession,
  type AuthenticatedSession,
} from '@/lib/server/session-context';

type FarmDatabase = AuthenticatedSession['supabase'];

export async function EggInventoryWorkspace({
  view,
  searchParams,
}: {
  view: 'stock' | 'purchases';
  searchParams: Promise<{ entry?: string; direction?: string; grade?: string }>;
}) {
  const [access, query] = await Promise.all([getCookieSession(), searchParams]);
  const inventory = view === 'stock';
  const href = inventory ? '/egg-stock' : '/egg-purchases';
  const title = inventory ? 'Egg stock' : 'Egg purchases';
  const description = inventory
    ? 'Review available and cold stock by grade and follow stock movements.'
    : 'Receive external eggs and review purchase records.';
  if (access.status === 'unauthenticated')
    redirect(`/login?next=${encodeURIComponent(href)}`);
  if (access.status === 'forbidden')
    return (
      <>
        <PageHeader title={title} description={description} />
        <AdminForbiddenState />
      </>
    );
  const { session, supabase } = access;
  const can = (code: string) => session.permissions.includes(code);
  const read = can(inventory ? 'eggs.stock.read' : 'purchases.read');
  const create = can(inventory ? 'eggs.stock.move' : 'purchases.create');
  const entry = create && (!read || query.entry === 'new');
  const canReadGrades = can('farm.setup.read');
  const canManage = session.roles.some(({ code }) => code === 'admin');
  const direction = query.direction === 'recover' ? 'recover' : 'store';
  const movementAction =
    direction === 'recover' ? 'Recover eggs' : 'Move eggs to cold storage';
  const action = inventory ? 'Move eggs' : 'Receive purchased eggs';
  return (
    <>
      <PageHeader
        title={
          entry
            ? inventory && query.direction
              ? movementAction
              : action
            : title
        }
        description={description}
        actions={
          <>
            {read && entry && (
              <WorkspaceAction href={href}>
                Back to {title.toLowerCase()}
              </WorkspaceAction>
            )}
            {create && !entry && (
              <WorkspaceAction href={`${href}?entry=new`} primary>
                {action}
              </WorkspaceAction>
            )}
            {inventory &&
              !entry &&
              (can('purchases.create') || can('purchases.read')) && (
                <WorkspaceAction href="/egg-purchases">
                  Egg purchases
                </WorkspaceAction>
              )}
          </>
        }
      />
      {!read && !create ? (
        <AdminForbiddenState />
      ) : inventory ? (
        entry ? (
          <EggRecordPanel headingId="move-eggs" title="Movement details">
            {moveForm(supabase, direction, query.grade, canManage)}
          </EggRecordPanel>
        ) : (
          <>
            <EggRecordPanel headingId="stock-by-grade" title="Stock by grade">
              {stockByGrade(supabase, create)}
            </EggRecordPanel>
            <EggRecordPanel
              headingId="stock-movements"
              title="Recent stock movements"
            >
              {stockMovements(supabase)}
            </EggRecordPanel>
          </>
        )
      ) : entry ? (
        <EggRecordPanel headingId="receive-eggs" title="Purchase details">
          {canReadGrades ? (
            purchaseForm(supabase, canManage)
          ) : (
            <p>
              Recording an egg purchase requires access to configured egg
              grades.
            </p>
          )}
        </EggRecordPanel>
      ) : (
        <EggRecordPanel headingId="egg-purchases" title="Recent egg purchases">
          {eggPurchases(
            supabase,
            canReadGrades || can('eggs.stock.read') || can('eggs.stock.move'),
          )}
        </EggRecordPanel>
      )}
    </>
  );
}

const loadGrades = cache((db: FarmDatabase) =>
  Promise.resolve(db.from('egg_grades').select('id,name').order('name')),
);
const loadSettings = cache((db: FarmDatabase) =>
  Promise.resolve(
    db.from('egg_stock_settings').select('include_dirty').single(),
  ),
);

async function stockByGrade(db: FarmDatabase, canMove: boolean) {
  const [stock, settings] = await Promise.all([
    db.rpc('get_egg_storage_stock'),
    loadSettings(db),
  ]);
  if (stock.error || settings.error) return <EggRecordsUnavailable />;
  return (
    <>
      <p>
        Dirty or stained eggs are{' '}
        {settings.data.include_dirty ? 'included in' : 'excluded from'} these
        totals.
      </p>
      {stock.data.length === 0 ? (
        <EmptyRecords>No egg grades have been configured.</EmptyRecords>
      ) : (
        (
          [
            ['available', 'Available stock'],
            ['cold', 'Cold storage'],
          ] as const
        ).map(([location, label]) => (
          <div key={location}>
            <h3 className="text-sm font-semibold">{label}</h3>
            <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
              {stock.data
                .filter((row) => row.location === location)
                .map((row) => (
                  <li
                    className="flex flex-wrap items-center justify-between gap-3 py-2"
                    key={row.grade_id}
                  >
                    <div>
                      <strong>
                        {row.grade_name} · {row.stock_count} eggs
                      </strong>
                      <p className="text-muted-foreground">
                        Good farm eggs {row.farm_good_count} · Dirty or stained{' '}
                        {row.farm_dirty_count} · Purchased {row.purchased_count}
                      </p>
                    </div>
                    {canMove &&
                      (Number(row.stock_count) > 0 ||
                        Number(row.farm_dirty_count) > 0) && (
                        <WorkspaceAction
                          href={`/egg-stock?entry=new&direction=${location === 'cold' ? 'recover' : 'store'}&grade=${row.grade_id}`}
                        >
                          {location === 'cold'
                            ? 'Recover eggs'
                            : 'Move to cold storage'}
                        </WorkspaceAction>
                      )}
                  </li>
                ))}
            </ul>
          </div>
        ))
      )}
    </>
  );
}

async function moveForm(
  db: FarmDatabase,
  direction: 'store' | 'recover',
  grade: string | undefined,
  canManage: boolean,
) {
  const [grades, settings] = await Promise.all([
    loadGrades(db),
    loadSettings(db),
  ]);
  if (grades.error || settings.error) return <EggRecordsUnavailable />;
  if (!grades.data.length)
    return (
      <SetupRequired
        canManage={canManage}
        links={[{ href: '/farm-setup/egg-grades', label: 'Manage egg grades' }]}
      >
        Add an egg grade before moving stock.
      </SetupRequired>
    );
  return (
    <EggStorageForm
      grades={grades.data}
      direction={direction}
      selectedGrade={
        grades.data.some(({ id }) => id === grade) ? grade : undefined
      }
      includeDirty={settings.data.include_dirty}
      today={currentFarmDate()}
    />
  );
}

async function stockMovements(db: FarmDatabase) {
  const [grades, movements] = await Promise.all([
    loadGrades(db),
    db
      .from('egg_storage_movements')
      .select('id,grade_id,moved_on,direction,egg_count,farm_count,dirty_count')
      .order('moved_on', { ascending: false })
      .order('id')
      .limit(50),
  ]);
  if (grades.error || movements.error) return <EggRecordsUnavailable />;
  const gradeNames = new Map(grades.data.map(({ id, name }) => [id, name]));
  return movements.data.length === 0 ? (
    <EmptyRecords>No stock movements recorded.</EmptyRecords>
  ) : (
    <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
      {movements.data.map((movement) => (
        <li key={movement.id}>
          {movement.moved_on} ·{' '}
          {gradeNames.get(movement.grade_id) ?? movement.grade_id} ·{' '}
          {movement.direction === 'store'
            ? 'Moved to cold storage'
            : 'Recovered to available stock'}{' '}
          · {movement.egg_count} eggs · Farm {movement.farm_count} · Purchased{' '}
          {movement.egg_count - movement.farm_count}
          {movement.dirty_count > 0 &&
            ` · Dirty or stained ${movement.dirty_count}`}
        </li>
      ))}
    </ul>
  );
}

async function purchaseForm(db: FarmDatabase, canManage: boolean) {
  const grades = await loadGrades(db);
  if (grades.error) return <EggRecordsUnavailable />;
  return grades.data.length ? (
    <EggPurchaseForm grades={grades.data} />
  ) : (
    <SetupRequired
      canManage={canManage}
      links={[{ href: '/farm-setup/egg-grades', label: 'Manage egg grades' }]}
    >
      Add an egg grade before receiving eggs.
    </SetupRequired>
  );
}

async function eggPurchases(db: FarmDatabase, canLoadGrades: boolean) {
  const [grades, purchases] = await Promise.all([
    canLoadGrades ? loadGrades(db) : null,
    db
      .from('egg_purchase_history')
      .select('id,purchased_on,source_name,grade_id,egg_count,purchase_cost')
      .order('purchased_on', { ascending: false })
      .order('id')
      .limit(50),
  ]);
  if (grades?.error || purchases.error) return <EggRecordsUnavailable />;
  const gradeNames = new Map(grades?.data?.map(({ id, name }) => [id, name]));
  return purchases.data.length === 0 ? (
    <EmptyRecords>No egg purchases recorded.</EmptyRecords>
  ) : (
    <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
      {purchases.data.map((row) => (
        <li key={row.id}>
          {row.purchased_on} · {row.source_name} ·{' '}
          {gradeNames.get(row.grade_id ?? '') ?? row.grade_id} · {row.egg_count}{' '}
          eggs · ₹{row.purchase_cost}
        </li>
      ))}
    </ul>
  );
}
