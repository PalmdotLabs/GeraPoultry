import { ReportDownload } from '@/components/admin/report-download';
import { dayLabel } from './format';
import { stockCounts, trays } from '@/lib/operations';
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
  type ColdStorageLocation,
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
  searchParams: Promise<{
    entry?: string;
    direction?: string;
    grade?: string;
    location?: string;
  }>;
}) {
  const [access, query] = await Promise.all([getCookieSession(), searchParams]);
  const inventory = view === 'stock';
  const href = inventory ? '/egg-stock' : '/egg-purchases';
  const title = inventory ? 'Egg stock' : 'Egg purchases';
  const description = inventory
    ? 'Review farm stock and eggs held at third-party facilities.'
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
    direction === 'recover' ? 'Recover to farm' : 'Send to cold storage';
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
            {inventory && read && !entryPage && (
              <ReportDownload path="/egg-stock" />
            )}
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
            {inventory && canManage && !entryPage && (
              <WorkspaceAction href="/farm-setup/cold-storage-locations">
                Cold storage locations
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
            {moveForm(
              supabase,
              direction,
              query.grade,
              query.location,
              canManage,
            )}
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
                    ? movementFocusId(direction, query.grade, query.location)
                    : 'new-egg-movement'
                }
                fallbackFocusId="new-egg-movement"
              >
                {entry &&
                  moveForm(
                    supabase,
                    direction,
                    query.grade,
                    query.location,
                    canManage,
                    true,
                  )}
              </WorkspaceOverlay>
            )}
          </>
        )
      ) : entry ? (
        <EggRecordPanel headingId="receive-eggs" title="Purchase details">
          {canReadGrades ? (
            purchaseForm(supabase, canManage, can('eggs.stock.read'))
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
  Promise.resolve(db.rpc('get_egg_stock_by_location', {}, { count: 'exact' })),
);
const loadLocations = cache((db: FarmDatabase) =>
  Promise.resolve(
    db
      .from('cold_storage_locations')
      .select('id,name,is_active')
      .order('name')
      .order('id'),
  ),
);

function movementFocusId(
  direction: 'store' | 'recover',
  grade: string,
  location?: string,
) {
  return ['egg-movement', direction, grade, location].filter(Boolean).join('-');
}

const loadGrades = cache((db: FarmDatabase) =>
  Promise.resolve(db.from('egg_grades').select('id,name').order('name')),
);
const loadSettings = cache((db: FarmDatabase) =>
  Promise.resolve(
    db.from('egg_stock_settings').select('include_dirty').single(),
  ),
);

const formatEggs = new Intl.NumberFormat('en-IN');
type StockRow = NonNullable<
  Awaited<ReturnType<typeof loadStorageStock>>['data']
>[number];

function StockRows({
  rows,
  canMove,
  location,
}: {
  rows: StockRow[];
  canMove: boolean;
  location?: ColdStorageLocation;
}) {
  const format = formatEggs;
  const direction = location ? 'recover' : 'store';
  const action = location ? 'Recover to farm' : 'Send to cold storage';
  const Arrow = location ? ArrowUpFromLine : ArrowDownToLine;
  return (
    <ul className="grid divide-y">
      {rows.map((row) => (
        <li className="grid gap-3 p-4 wrap-anywhere" key={row.grade_id}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <strong className="text-sm">{row.grade_name}</strong>
            <span className="text-lg font-semibold tabular-nums">
              {format.format(stockCounts(row).physical)} eggs ·{' '}
              {trays(stockCounts(row).physical)}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {location ? (
              'Recover before sale'
            ) : (
              <strong className="text-primary">
                {format.format(stockCounts(row).sellable)} sellable ·{' '}
                {trays(stockCounts(row).sellable)}
              </strong>
            )}{' '}
            · {format.format(BigInt(row.stock_count))} in counted stock
          </p>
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
                  href={`/egg-stock?entry=new&direction=${direction}&grade=${row.grade_id}${location ? `&location=${location.id}` : ''}`}
                  scroll={false}
                  id={movementFocusId(direction, row.grade_id, location?.id)}
                >
                  <Arrow aria-hidden="true" /> {action}
                </WorkspaceAction>
              </div>
            )}
        </li>
      ))}
    </ul>
  );
}

function StockHeading({
  label,
  rows,
  cold = false,
}: {
  label: string;
  rows: StockRow[];
  cold?: boolean;
}) {
  const Icon = cold ? Snowflake : Boxes;
  const total = rows.reduce(
    (count, row) => count + stockCounts(row).physical,
    0n,
  );
  return (
    <div className="flex flex-wrap items-center gap-3 bg-[var(--tone-wash)] p-4 text-[var(--tone-ink)]">
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      <h3 className="text-sm font-semibold">{label}</h3>
      {!cold && (
        <strong>
          {formatEggs.format(
            rows.reduce((n, r) => n + stockCounts(r).sellable, 0n),
          )}{' '}
          sellable
        </strong>
      )}
      <p className="ml-auto text-2xl font-semibold tabular-nums">
        {formatEggs.format(total)}{' '}
        <span className="text-sm font-medium">eggs</span>
      </p>
    </div>
  );
}

async function stockByGrade(db: FarmDatabase, canMove: boolean) {
  const [stock, settings, locations] = await Promise.all([
    loadStorageStock(db),
    loadSettings(db),
    loadLocations(db),
  ]);
  if (
    stock.error ||
    settings.error ||
    locations.error ||
    stock.data.length !== stock.count
  )
    return <EggRecordsUnavailable />;
  const farmRows = stock.data.filter((row) => row.location_id === null);
  const coldRows = stock.data.filter((row) => row.location_id !== null);
  const rowsByLocation = new Map<string, StockRow[]>();
  for (const row of coldRows) {
    const rows = rowsByLocation.get(row.location_id) ?? [];
    rows.push(row);
    rowsByLocation.set(row.location_id, rows);
  }

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Physical totals include dirty or stained eggs. They cannot be sold and
        are {settings.data.include_dirty ? 'included in' : 'excluded from'}{' '}
        counted stock. Cold eggs must be recovered before sale.
      </p>
      {farmRows.length === 0 ? (
        <EmptyRecords>No egg grades have been configured.</EmptyRecords>
      ) : (
        <div className="grid min-w-0 items-start gap-4 md:grid-cols-2">
          <section
            data-tone="gold"
            className="min-w-0 overflow-hidden rounded-xl border"
          >
            <StockHeading label="Physically at farm" rows={farmRows} />
            <StockRows rows={farmRows} canMove={canMove} />
          </section>
          <section
            data-tone="blue"
            className="min-w-0 overflow-hidden rounded-xl border"
          >
            <StockHeading
              label="Third-party cold storage"
              rows={coldRows}
              cold
            />
            {rowsByLocation.size ? (
              <div className="divide-y">
                {locations.data.map((location) => {
                  const rows = rowsByLocation.get(location.id);
                  if (!rows) return null;
                  return (
                    <section key={location.id}>
                      <h4 className="bg-muted px-4 py-3 text-sm font-semibold wrap-anywhere">
                        {location.name}
                        {location.is_active ? '' : ' (inactive)'}
                      </h4>
                      <StockRows
                        rows={rows}
                        canMove={canMove}
                        location={location}
                      />
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="p-4">
                <EmptyRecords>
                  No eggs in third-party cold storage.
                </EmptyRecords>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

async function moveForm(
  db: FarmDatabase,
  direction: 'store' | 'recover',
  grade: string | undefined,
  location: string | undefined,
  canManage: boolean,
  showBalances = false,
) {
  const [grades, settings, stock, locations] = await Promise.all([
    loadGrades(db),
    loadSettings(db),
    showBalances ? loadStorageStock(db) : null,
    loadLocations(db),
  ]);
  if (
    grades.error ||
    settings.error ||
    locations.error ||
    stock?.error ||
    (stock && stock.data.length !== stock.count)
  )
    return <EggRecordsUnavailable />;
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
      key={JSON.stringify([direction, grade, location])}
      grades={grades.data}
      locations={locations.data}
      canManage={canManage}
      selectedLocation={
        locations.data.find(
          ({ id, is_active }) =>
            id === location && (direction === 'recover' || is_active),
        )?.id
      }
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
  const [grades, movements, locations] = await Promise.all([
    loadGrades(db),

    db
      .from('egg_storage_movements')
      .select(
        'id,grade_id,moved_on,direction,egg_count,farm_count,dirty_count,location_id',
      )
      .order('moved_on', { ascending: false })
      .order('id')
      .limit(50),
    loadLocations(db),
  ]);
  if (grades.error || movements.error || locations.error)
    return <EggRecordsUnavailable />;
  const gradeNames = new Map(grades.data.map(({ id, name }) => [id, name]));
  const facilityNames = new Map(
    locations.data.map(({ id, name }) => [id, name]),
  );
  return movements.data.length === 0 ? (
    <EmptyRecords>No stock movements recorded.</EmptyRecords>
  ) : (
    <ul className="grid gap-2 divide-y text-sm [&>li]:min-w-0 [&>li]:wrap-anywhere [&>li]:pb-2">
      {movements.data.map((movement) => (
        <li key={movement.id}>
          {dayLabel(movement.moved_on)} ·{' '}
          {gradeNames.get(movement.grade_id) ?? movement.grade_id} ·{' '}
          {movement.direction === 'store'
            ? `Sent to ${facilityNames.get(movement.location_id) ?? 'cold storage'}`
            : `Recovered to farm from ${facilityNames.get(movement.location_id) ?? 'cold storage'}`}{' '}
          · #{movement.id.slice(0, 8)} · {movement.egg_count} eggs ·{' '}
          {trays(movement.egg_count)} · Farm {movement.farm_count} · Purchased{' '}
          {movement.egg_count - movement.farm_count}
          {movement.dirty_count > 0 &&
            ` · Dirty or stained ${movement.dirty_count}`}
        </li>
      ))}
    </ul>
  );
}

async function purchaseForm(
  db: FarmDatabase,
  canManage: boolean,
  showStock: boolean,
) {
  const [grades, suppliers, stock] = await Promise.all([
    loadGrades(db),
    db.from('suppliers').select('name').order('name'),
    showStock ? loadStorageStock(db) : null,
  ]);
  const farm =
    stock?.data && stock.data.length === stock.count
      ? stock.data.filter((r) => r.location_id === null)
      : null;
  if (grades.error) return <EggRecordsUnavailable />;
  return grades.data.length || canManage ? (
    <EggPurchaseForm
      suppliers={suppliers.data?.map((s) => s.name) ?? []}
      grades={grades.data.map((g) => {
        const row = farm?.find((r) => r.grade_id === g.id);
        return {
          ...g,
          available: row
            ? String(stockCounts(row).sellable)
            : farm
              ? '0'
              : undefined,
        };
      })}
      canManage={canManage}
    />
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
          {dayLabel(row.purchased_on)} · {row.source_name} ·{' '}
          {gradeNames.get(row.grade_id ?? '') ?? row.grade_id} · {row.egg_count}{' '}
          eggs · {trays(row.egg_count)} · ₹{row.purchase_cost} · #
          {row.id.slice(0, 8)}
        </li>
      ))}
    </ul>
  );
}
