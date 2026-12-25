import { allRows } from '@/lib/server/report-pdf/types';
import { eggRateLabel } from '@/lib/operations';
import { NextResponse } from 'next/server';
import {
  operationViewSchema,
  operationGrants,
  operationResponseSchema,
  type OperationView,
  type OperationData,
} from '@poultry/validation';
import { readOpenSales } from '@/lib/server/payment-reminders';
import { currentFarmDate } from '@/lib/server/report-date';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  requireAdministrativeAccess,
  type AdministrativeContext,
} from '@/lib/server/admin-api';

export const dynamic = 'force-dynamic';
// Lists used in selectors and totals must be complete. Only history explicitly
// requested as the latest 50 may be truncated.
function complete<T>(result: {
  error: unknown;
  data: T[] | null;
  count: number | null;
}) {
  if (result.error || !result.data || result.count !== result.data.length)
    throw new Error('Incomplete operational list');
  return result.data;
}
const setupTables = {
  ingredient: 'feed_ingredients',
  medicine: 'medicines',
  vaccine: 'vaccines',
  expense: 'expense_categories',
  eggPurchase: 'egg_grades',
} as const;
async function read(
  view: OperationView,
  { supabase: db, session }: AdministrativeContext,
) {
  const data: OperationData = {
    view,
    items: [],
    customers: [],
    prices: [],
    records: [],
  };
  const today = currentFarmDate();
  if (
    view === 'eggPurchase' &&
    !session.permissions.includes('farm.setup.read')
  )
    throw new AdministrativeHttpError(
      403,
      'FORBIDDEN',
      'Egg grade access required.',
    );
  if (
    view === 'ingredient' ||
    view === 'medicine' ||
    view === 'vaccine' ||
    view === 'expense' ||
    view === 'eggPurchase'
  ) {
    data.items = complete(
      await db
        .from(setupTables[view])
        .select('id,name', { count: 'exact' })
        .order('name')
        .order('id'),
    );
  }
  if (view === 'ingredient') {
    data.brokers = await allRows((start, end) =>
      db
        .from('brokers')
        .select('id,name', { count: 'exact' })
        .order('name')
        .order('id')
        .range(start, end),
    );
  }
  if (view === 'tray' || view === 'eggSale' || view === 'feedSale') {
    data.customers = complete(
      await db
        .from('customers')
        .select('id,name', { count: 'exact' })
        .order('name')
        .order('id'),
    );
  }
  if (view === 'eggSale') {
    const rows = complete(
      await db.rpc('get_egg_saleable_stock', {}, { count: 'exact' }),
    );
    data.items = rows.map((r) => ({
      id: r.grade_id,
      name: r.grade_name,
      available: r.available_eggs,
    }));
    if (session.permissions.includes('eggs.sales.read')) {
      const prices = await db
        .from('egg_sale_history')
        .select('customer_name,grade_name,unit_price,sold_on')
        .order('sold_on', { ascending: false })
        .order('id')
        .limit(50);
      data.prices = (prices.data ?? []).flatMap((r) =>
        r.unit_price
          ? [
              {
                customer: r.customer_name,
                item: r.grade_name,
                price: r.unit_price,
                date: r.sold_on,
              },
            ]
          : [],
      );
    }
  }
  if (view === 'feedSale' || view === 'production') {
    const rows = complete(
      await db
        .from('finished_feed_stock')
        .select('id,name,quantity_kg', { count: 'exact' })
        .order('name')
        .order('id'),
    );
    for (const r of rows) {
      if (!r.id || !r.name || r.quantity_kg === null)
        throw new Error('Invalid mill balance');
      data.items.push({ id: r.id, name: r.name, available: r.quantity_kg });
    }
  }
  if (view === 'payment' || view === 'receivables') {
    const sales = await readOpenSales(db, today, 'all');
    if (!sales) throw new Error('Incomplete ledger');
    if (view === 'receivables') {
      const totals = complete(
        await db.rpc(
          'get_customer_receivable_totals',
          { p_today: today },
          { count: 'exact' },
        ),
      );
      for (const r of totals)
        data.records.push({
          id: r.customer_id,
          title: r.customer_name + ' · ₹' + r.outstanding + ' outstanding',
          detail: 'Overdue ₹' + r.overdue_amount,
        });
    }
    for (const s of sales) {
      const days = Math.round(
        (Date.parse(today) - Date.parse(s.due_on)) / 86400000,
      );
      const due =
        days === 0
          ? 'Due today'
          : days > 0
            ? days + ' days overdue'
            : 'Due ' + s.due_on;
      const title = s.customer_name + ' · ' + s.kind + ' · ₹' + s.outstanding;
      if (view === 'payment')
        data.items.push({
          id: s.id,
          name: title + ' · ' + s.sold_on + ' · ' + s.id.slice(0, 8),
          available: s.outstanding,
        });
      else
        data.records.push({
          id: s.id,
          title,
          detail:
            due +
            ' · Sold ' +
            s.sold_on +
            ' · Paid ₹' +
            s.paid_amount +
            ' of ₹' +
            s.total_amount +
            ' · ' +
            s.payment_terms,
          alert: days >= 0,
        });
    }
  }
  if (view === 'ingredients') {
    const rows = complete(
      await db
        .from('feed_ingredient_stock')
        .select('id,name,quantity_kg,low_stock,low_stock_kg', {
          count: 'exact',
        })
        .order('name')
        .order('id'),
    );
    for (const r of rows)
      data.records.push({
        id: r.id,
        title: r.name + ' · ' + r.quantity_kg + ' kg',
        detail:
          r.low_stock_kg === null
            ? 'No threshold set'
            : 'Low below ' + r.low_stock_kg + ' kg',
        alert: r.low_stock === true,
      });
    const history = await db
      .from('ingredient_purchase_history')
      .select(
        'id,ingredient,purchased_on,quantity_kg,purchase_cost,supplier,broker,material_cost,brokerage',
      )
      .order('purchased_on', { ascending: false })
      .order('id')
      .limit(50);
    if (history.error) throw history.error;
    for (const r of history.data)
      data.records.push({
        id: r.id,
        title: 'Received · ' + r.ingredient + ' · ' + r.quantity_kg + ' kg',
        detail:
          r.purchased_on +
          ' · ' +
          r.supplier +
          (r.broker
            ? ' · Material ₹' +
              r.material_cost +
              ' · ' +
              r.broker +
              ' brokerage ₹' +
              r.brokerage
            : '') +
          ' · Stock cost ₹' +
          r.purchase_cost,
      });
  }
  if (view === 'production') {
    const history = await db
      .from('feed_batch_history')
      .select(
        'id,name,version,produced_on,produced_kg,ingredient_cost,cost_per_kg',
      )
      .order('produced_on', { ascending: false })
      .order('id')
      .limit(50);
    if (history.error) throw history.error;
    for (const r of history.data)
      data.records.push({
        id: r.id,
        title: r.name + ' v' + r.version + ' · ' + r.produced_kg + ' kg',
        detail:
          r.produced_on +
          ' · ₹' +
          r.ingredient_cost +
          ' · ₹' +
          r.cost_per_kg +
          '/kg',
      });
  }
  if (view === 'trays') {
    const rows = complete(
      await db.rpc('get_plastic_tray_balances', {}, { count: 'exact' }),
    );
    for (const r of rows)
      data.records.push({
        id: r.customer_id,
        title: r.customer_name + ' · ' + r.outstanding + ' outstanding',
        detail:
          'Issued ' +
          r.issued +
          ' · Good ' +
          r.good +
          ' · Damaged ' +
          r.damaged +
          ' · Adjustments ' +
          r.adjustments,
      });
  }
  if (view === 'expenses') {
    const history = await db
      .from('expense_history')
      .select('id,category,expense_date,amount,payment_method,remarks')
      .order('expense_date', { ascending: false })
      .order('id')
      .limit(50);
    if (history.error) throw history.error;
    for (const r of history.data)
      data.records.push({
        id: r.id,
        title: r.category + ' · ₹' + r.amount,
        detail: [r.expense_date, r.payment_method, r.remarks]
          .filter(Boolean)
          .join(' · '),
      });
  }
  if (view === 'eggSales' || view === 'feedSales') {
    const history =
      view === 'eggSales'
        ? await db
            .from('egg_sale_history')
            .select(
              'id,customer_name,sold_on,due_on,total_amount,grade_name,egg_count,unit_price,dispatch_rates,plastic_tray_count,paper_tray_count',
            )
            .order('sold_on', { ascending: false })
            .order('id')
            .limit(50)
        : await db
            .from('feed_sale_history')
            .select(
              'id,customer_name,sold_on,due_on,total_amount,formula_name,quantity_kg',
            )
            .order('sold_on', { ascending: false })
            .order('id')
            .limit(50);
    if (history.error) throw history.error;
    for (const r of history.data)
      data.records.push({
        id: r.id,
        title: r.customer_name + ' · ₹' + r.total_amount,
        detail:
          r.sold_on +
          ' · Due ' +
          r.due_on +
          ' · ' +
          ('egg_count' in r
            ? r.grade_name +
              ' · ' +
              r.egg_count +
              ' eggs · Plastic ' +
              r.plastic_tray_count +
              ' · Paper ' +
              r.paper_tray_count +
              ' · ' +
              eggRateLabel(r) +
              ' per egg'
            : r.formula_name + ' · ' + r.quantity_kg + ' kg'),
      });
  }
  return data;
}
export async function GET(
  request: Request,
  context: { params: Promise<{ view: string }> },
) {
  const requestId = crypto.randomUUID();
  try {
    const view = operationViewSchema.safeParse((await context.params).view);
    if (!view.success)
      throw new AdministrativeHttpError(404, 'NOT_FOUND', 'Unknown operation.');
    const access = await requireAdministrativeAccess(
      request,
      operationGrants[view.data],
      { requestId },
    );
    return NextResponse.json(
      operationResponseSchema.parse({ data: await read(view.data, access) }),
      { headers: adminResponseHeaders },
    );
  } catch (error) {
    return handleApiError(error, requestId);
  }
}
