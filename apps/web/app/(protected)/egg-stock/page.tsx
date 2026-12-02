import { EmptyRecords } from '@/components/admin/empty-records';
import { SectionLinks } from '@/components/admin/section-links';
import type { Metadata } from 'next';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { AdminForbiddenState } from '@/components/admin/admin-states';
import {
  EggRecordPanel,
  EggRecordsUnavailable,
} from '@/components/admin/egg-record-panel';
import {
  EggPurchaseForm,
  EggStockSettingsForm,
  EggStorageForm,
} from '@/components/admin/egg-stock-forms';
import { PageHeader } from '@/components/admin/page-header';
import { currentFarmDate } from '@/lib/server/report-date';
import {
  getCookieSession,
  type AuthenticatedSession,
} from '@/lib/server/session-context';

type FarmDatabase = AuthenticatedSession['supabase'];

export const metadata: Metadata = { title: 'Egg stock' };

export default async function EggStockPage() {
  const access = await getCookieSession();
  if (access.status === 'unauthenticated') redirect('/login?next=%2Fegg-stock');
  const header = (
    <PageHeader
      title="Egg stock"
      description="Review farm collections and purchased eggs by grade."
    />
  );
  return (
    <>
      {header}
      {access.status === 'forbidden' ? (
        <AdminForbiddenState />
      ) : (
        <EggStockContent access={access} />
      )}
    </>
  );
}

function EggStockContent({ access }: { access: AuthenticatedSession }) {
  const { session, supabase } = access;
  const canMove = session.permissions.includes('eggs.stock.move');
  const canReadStock = session.permissions.includes('eggs.stock.read');
  const canReadPurchases = session.permissions.includes('purchases.read');
  const canCreate = session.permissions.includes('purchases.create');
  const canReadGrades = session.permissions.includes('farm.setup.read');
  const canManage = session.roles.some(({ code }) => code === 'admin');
  if (!canReadStock && !canMove && !canReadPurchases && !canCreate)
    return <AdminForbiddenState />;

  return (
    <div className="grid min-w-0 gap-4">
      <SectionLinks
        sections={[
          canReadStock && { id: 'stock-by-grade', title: 'Stock by grade' },
          canMove && { id: 'move-eggs', title: 'Move eggs' },
          canReadStock && { id: 'stock-movements', title: 'Movements' },
          canCreate && { id: 'receive-eggs', title: 'Receive eggs' },
          canReadPurchases && { id: 'egg-purchases', title: 'Purchases' },
        ]}
      />
      {canReadStock && (
        <EggRecordPanel headingId="stock-by-grade" title="Stock by grade">
          {stockByGrade(supabase, canManage)}
        </EggRecordPanel>
      )}
      {canMove && (
        <EggRecordPanel headingId="move-eggs" title="Move eggs">
          {moveForm(supabase)}
        </EggRecordPanel>
      )}
      {canReadStock && (
        <EggRecordPanel
          headingId="stock-movements"
          title="Recent stock movements"
        >
          {stockMovements(supabase)}
        </EggRecordPanel>
      )}
      {canCreate && (
        <EggRecordPanel headingId="receive-eggs" title="Receive purchased eggs">
          {canReadGrades ? (
            purchaseForm(supabase)
          ) : (
            <p>
              Recording an egg purchase requires access to configured egg
              grades.
            </p>
          )}
        </EggRecordPanel>
      )}
      {canReadPurchases && (
        <EggRecordPanel headingId="egg-purchases" title="Recent egg purchases">
          {eggPurchases(supabase, canReadStock || canMove || canReadGrades)}
        </EggRecordPanel>
      )}
    </div>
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

async function stockByGrade(db: FarmDatabase, canManage: boolean) {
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
                  <li key={row.grade_id}>
                    <strong>
                      {row.grade_name} · {row.stock_count} eggs
                    </strong>{' '}
                    · Farm good {row.farm_good_count} · Farm dirty{' '}
                    {row.farm_dirty_count} · Purchased {row.purchased_count}
                  </li>
                ))}
            </ul>
          </div>
        ))
      )}
      {canManage && (
        <EggStockSettingsForm includeDirty={settings.data.include_dirty} />
      )}
    </>
  );
}

async function moveForm(db: FarmDatabase) {
  const [grades, settings] = await Promise.all([
    loadGrades(db),
    loadSettings(db),
  ]);
  if (grades.error || settings.error) return <EggRecordsUnavailable />;
  return (
    <EggStorageForm
      grades={grades.data}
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

async function purchaseForm(db: FarmDatabase) {
  const grades = await loadGrades(db);
  if (grades.error) return <EggRecordsUnavailable />;
  return <EggPurchaseForm grades={grades.data} />;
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
