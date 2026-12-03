import { WorkspaceOverlay } from './workspace-overlay';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Snowflake,
} from 'lucide-react';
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
  const entryPage = entry && !(inventory && read);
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
          entryPage
            ? inventory && query.direction
              ? movementAction
              : action
            : title
        }
        description={description}
        actions={
          <>
            {read && entryPage && (
              <WorkspaceAction href={href}>
                Back to {title.toLowerCase()}
              </WorkspaceAction>
            )}
            {create && !entryPage && (
              <WorkspaceAction
                href={`${href}?entry=new`}
                id={inventory ? 'new-egg-movement' : undefined}
                scroll={!inventory}
                primary
              >
                {action}
              </WorkspaceAction>
            )}
            {inventory &&
              !entryPage &&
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
        entryPage ? (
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
            {create && (
              <WorkspaceOverlay
                title={query.direction ? movementAction : action}
                panel
                active={entry}
                closeHref={href}
                focusId={
                  query.grade
                    ? `egg-movement-${direction}-${query.grade}`
                    : 'new-egg-movement'
                }
                fallbackFocusId="new-egg-movement"
              >
                {entry &&
                  moveForm(supabase, direction, query.grade, canManage, true)}
              </WorkspaceOverlay>
            )}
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

const loadStorageStock = cache((db: FarmDatabase) =>
  Promise.resolve(db.rpc('get_egg_storage_stock')),
);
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
    loadStorageStock(db),
    loadSettings(db),
  ]);
  if (stock.error || settings.error) return <EggRecordsUnavailable />;
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Dirty or stained eggs are{' '}
        {settings.data.include_dirty ? 'included in' : 'excluded from'} these
        totals.
      </p>
      {stock.data.length === 0 ? (
        <EmptyRecords>No egg grades have been configured.</EmptyRecords>
      ) : (
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          {(
            [
              {
                location: 'available',
                label: 'Available stock',
                icon: Boxes,
                tone: 'gold',
                action: 'Move to cold storage',
                direction: 'store',
                arrow: ArrowDownToLine,
              },
              {
                location: 'cold',
                label: 'Cold storage',
                icon: Snowflake,
                tone: 'blue',
                action: 'Recover eggs',
                direction: 'recover',
                arrow: ArrowUpFromLine,
              },
            ] as const
          ).map(
            ({
              location,
              label,
              icon: Icon,
              tone,
              action,
              direction,
              arrow: Arrow,
            }) => {
              const rows = stock.data.filter(
                (row) => row.location === location,
              );
              const format = new Intl.NumberFormat('en-IN');
              const total = rows.reduce(
                (count, row) => count + BigInt(row.stock_count),
                0n,
              );
              return (
                <section
                  key={location}
                  data-tone={tone}
                  className="min-w-0 overflow-hidden rounded-xl border"
                >
                  <div className="flex flex-wrap items-center gap-3 bg-[var(--tone-wash)] p-4 text-[var(--tone-ink)]">
                    <Icon className="size-5 shrink-0" aria-hidden="true" />
                    <h3 className="text-sm font-semibold">{label}</h3>
                    <p className="ml-auto text-2xl font-semibold tabular-nums">
                      {format.format(total)}{' '}
                      <span className="text-sm font-medium">eggs</span>
                    </p>
                  </div>
                  <ul className="grid divide-y">
                    {rows.map((row) => (
                      <li
                        className="grid gap-3 p-4 wrap-anywhere"
                        key={row.grade_id}
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <strong className="text-sm">{row.grade_name}</strong>
                          <span className="text-lg font-semibold tabular-nums">
                            {format.format(BigInt(row.stock_count))}
                          </span>
                        </div>
                        <dl className="grid grid-cols-3 gap-1 text-xs text-muted-foreground">
                          <div>
                            <dt>Good farm</dt>
                            <dd className="mt-1 font-semibold text-foreground">
                              {format.format(BigInt(row.farm_good_count))}
                            </dd>
                          </div>
                          <div>
                            <dt>Dirty or stained</dt>
                            <dd className="mt-1 font-semibold text-foreground">
                              {format.format(BigInt(row.farm_dirty_count))}
                            </dd>
                          </div>
                          <div>
                            <dt>Purchased</dt>
                            <dd className="mt-1 font-semibold text-foreground">
                              {format.format(BigInt(row.purchased_count))}
                            </dd>
                          </div>
                        </dl>
                        {canMove &&
                          (Number(row.stock_count) > 0 ||
                            Number(row.farm_dirty_count) > 0) && (
                            <div>
                              <WorkspaceAction
                                href={`/egg-stock?entry=new&direction=${direction}&grade=${row.grade_id}`}
                                scroll={false}
                                id={`egg-movement-${direction}-${row.grade_id}`}
                              >
                                <Arrow aria-hidden="true" /> {action}
                              </WorkspaceAction>
                            </div>
                          )}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            },
          )}
        </div>
      )}
    </>
  );
}

async function moveForm(
  db: FarmDatabase,
  direction: 'store' | 'recover',
  grade: string | undefined,
  canManage: boolean,
  showBalances = false,
) {
  const [grades, settings, stock] = await Promise.all([
    loadGrades(db),
    loadSettings(db),
    showBalances ? loadStorageStock(db) : null,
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
      balances={stock?.data ?? undefined}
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
  return grades.data.length || canManage ? (
    <EggPurchaseForm grades={grades.data} canManage={canManage} />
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
