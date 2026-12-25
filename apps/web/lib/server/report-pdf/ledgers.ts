import { eggRateLabel } from '@/lib/operations';
import { stockCounts, trays } from '../../operations';
import {
  ageing,
  paymentReminders,
  readOpenSales,
  reminderTotal,
} from '../payment-reminders';
import { optionalRange, periodLabel, periodReport } from './period';
import {
  allRows,
  InvalidFilters,
  reference,
  required,
  type Client,
  type Filters,
  type Report,
  type Section,
} from './types';

export async function receivables(
  db: Client,
  input: Filters,
  today: string,
): Promise<Report> {
  const { type = 'all', due = 'all' } = input;
  if (!(
    (type === 'all' || type === 'egg' || type === 'feed') &&
    (due === 'all' || due === 'today' || due === 'overdue')
  ))
    throw new InvalidFilters();
  const range = optionalRange(input);
  const open = required(await readOpenSales(db, today, type));
  const sales = range
    ? open.filter((r) => r.sold_on >= range.from && r.sold_on <= range.to)
    : open;
  const groups = paymentReminders(sales, today);
  const visible = due === 'all' ? sales : groups[due];
  const sections: Section[] = [
    {
      title: 'Open sales',
      headers: [
        'Due',
        'Customer',
        'Type',
        'Sale',
        'Sold',
        'Amount',
        'Paid',
        'Outstanding',
        'Status',
      ],
      numeric: [5, 6, 7],
      rows: visible.map((r) => [
        r.due_on,
        r.customer_name,
        r.kind,
        reference(r.id),
        r.sold_on,
        '₹' + r.total_amount,
        '₹' + r.paid_amount,
        '₹' + r.outstanding,
        r.overdue ? 'Overdue' : r.due_on === today ? 'Due today' : 'Upcoming',
      ]),
    },
  ];
  if (due !== 'today' && groups.overdue.length) {
    sections.push({
      title: 'Overdue balances by age',
      headers: ['Overdue', 'Sales', 'Outstanding'],
      numeric: [1, 2],
      rows: ageing(groups.overdue, today).map((b) => [
        b.label,
        b.rows.length,
        reminderTotal(b.rows),
      ]),
    });
  }
  if (type === 'all' && due === 'all') {
    const [customers, payments] = await Promise.all([
      allRows((start, end) =>
        db
          .rpc(
            'get_customer_receivable_totals',
            { p_today: today },
            { count: 'exact' },
          )
          .order('customer_name')
          .order('customer_id')
          .range(start, end),
      ),
      allRows((start, end) => {
        const q = db
          .from('customer_payment_history')
          .select('id,customer_name,sale_id,paid_on,amount,remarks', {
            count: 'exact',
          })
          .order('paid_on', { ascending: false })
          .order('id');
        if (range) q.gte('paid_on', range.from).lte('paid_on', range.to);
        return q.range(start, end);
      }),
    ]);
    sections.unshift({
      title: 'Current customer balances (all dates)',
      headers: ['Customer', 'Outstanding', 'Overdue'],
      numeric: [1, 2],
      rows: customers.map((r) => [
        r.customer_name,
        '₹' + r.outstanding,
        '₹' + r.overdue_amount,
      ]),
    });
    sections.push({
      title: 'Payments',
      headers: ['Date', 'Customer', 'Sale', 'Amount', 'Receipt', 'Remarks'],
      numeric: [3],
      rows: payments.map((r) => [
        r.paid_on,
        r.customer_name,
        reference(r.sale_id),
        '₹' + r.amount,
        reference(r.id),
        r.remarks ?? '',
      ]),
    });
  }
  return {
    subtitle:
      periodLabel(range) +
      '  ·  ' +
      { all: 'All sales', egg: 'Egg sales', feed: 'Feed sales' }[type] +
      '  ·  ' +
      { all: 'All due dates', today: 'Due today', overdue: 'Overdue' }[due],
    note: range
      ? 'Open sales use sale dates and payments use receipt dates. Outstanding amounts and overdue status are current.'
      : undefined,
    metrics: [
      ['Matching sales', visible.length],
      ['Outstanding', reminderTotal(visible)],
      ...(due === 'all'
        ? ([
            ['Overdue', reminderTotal(groups.overdue)],
            ['Due today', reminderTotal(groups.today)],
          ] as [string, string][])
        : []),
    ],
    sections,
  };
}

export async function trayLedger(db: Client, input: Filters): Promise<Report> {
  const range = optionalRange(input);
  // The recent-dispatch query caps paper trays at 50. The activity RPC
  // includes the complete history under the same trays.read permission.
  const [balances, history] = await Promise.all([
    allRows((start, end) =>
      db
        .rpc('get_plastic_tray_balances', {}, { count: 'exact' })
        .order('customer_name')
        .order('customer_id')
        .range(start, end),
    ),
    periodReport(
      db,
      'trays',
      range ?? { from: '0001-01-01', to: '9999-12-31' },
    ),
  ]);
  return {
    ...history,
    subtitle: periodLabel(range),
    sections: [
      {
        title: 'Current plastic balances (all dates)',
        headers: [
          'Customer',
          'Issued',
          'Good returns',
          'Damaged returns',
          'Adjustments',
          'Outstanding',
        ],
        numeric: [1, 2, 3, 4, 5],
        rows: balances.map((r) => [
          r.customer_name,
          r.issued,
          r.good,
          r.damaged,
          r.adjustments,
          r.outstanding,
        ]),
      },
      ...history.sections,
    ],
  };
}

export async function eggSales(db: Client, input: Filters): Promise<Report> {
  const range = optionalRange(input);
  const rows = await allRows((start, end) => {
    const q = db
      .from('egg_sale_history')
      .select(
        'id,customer_name,sold_on,grade_name,egg_count,unit_price,dispatch_rates,total_amount,plastic_tray_count,paper_tray_count,payment_terms,due_on',
        { count: 'exact' },
      )
      .order('sold_on', { ascending: false })
      .order('id');
    if (range) q.gte('sold_on', range.from).lte('sold_on', range.to);
    return q.range(start, end);
  });
  return {
    subtitle: periodLabel(range),
    sections: [
      {
        title: 'Egg dispatches',
        headers: [
          'Date',
          'Customer',
          'Grade',
          'Eggs',
          'Unit price',
          'Amount',
          'Trays sent',
          'Terms and due date',
          'Sale',
        ],
        numeric: [3, 4, 5],
        rows: rows.map((r) => [
          r.sold_on,
          r.customer_name,
          r.grade_name,
          r.egg_count,
          eggRateLabel(r),
          '₹' + r.total_amount,
          r.plastic_tray_count + ' plastic\n' + r.paper_tray_count + ' paper',
          r.payment_terms + '\n' + r.due_on,
          reference(r.id),
        ]),
      },
    ],
  };
}

export async function eggStock(db: Client, input: Filters): Promise<Report> {
  const range = optionalRange(input);
  const [stock, locations, grades, movements, settings] = await Promise.all([
    allRows((start, end) =>
      db
        .rpc('get_egg_stock_by_location', {}, { count: 'exact' })
        .order('location_id', { nullsFirst: true })
        .order('grade_name')
        .order('grade_id')
        .range(start, end),
    ),
    allRows((start, end) =>
      db
        .from('cold_storage_locations')
        .select('id,name,is_active', { count: 'exact' })
        .order('id')
        .range(start, end),
    ),
    allRows((start, end) =>
      db
        .from('egg_grades')
        .select('id,name', { count: 'exact' })
        .order('id')
        .range(start, end),
    ),
    allRows((start, end) => {
      const q = db
        .from('egg_storage_movements')
        .select(
          'id,location_id,grade_id,direction,moved_on,egg_count,farm_count,dirty_count',
          { count: 'exact' },
        )
        .order('moved_on', { ascending: false })
        .order('id');
      if (range) q.gte('moved_on', range.from).lte('moved_on', range.to);
      return q.range(start, end);
    }),
    db.from('egg_stock_settings').select('include_dirty').single(),
  ]);
  const facilities = new Map(
    locations.map((r) => [r.id, r.name + (r.is_active ? '' : ' (inactive)')]),
  );
  const names = new Map(grades.map((r) => [r.id, r.name]));
  let farm = 0n,
    cold = 0n,
    available = 0n;
  const rows = stock.map((r) => {
    const { physical, sellable } = stockCounts(r);
    if (r.location_id) cold += physical;
    else {
      farm += physical;
      available += sellable;
    }
    return [
      r.location_id ? required(facilities.get(r.location_id)) : 'Farm',
      r.grade_name,
      r.farm_good_count,
      r.farm_dirty_count,
      r.purchased_count,
      physical,
      r.stock_count,
      r.location_id ? 0 : sellable,
      trays(physical),
    ];
  });
  return {
    subtitle: 'Storage movements  ·  ' + periodLabel(range),
    metrics: [
      ['Farm eggs', farm],
      ['Sellable', available],
      ['In cold storage', cold],
    ],
    note:
      'Dirty or stained eggs are ' +
      (required(settings.data).include_dirty
        ? 'included in'
        : 'excluded from') +
      ' counted stock. They cannot be sold. Recover cold eggs before sale.',
    sections: [
      {
        title: 'Current balances (all dates)',
        headers: [
          'Location',
          'Grade',
          'Good farm',
          'Dirty or stained',
          'Purchased',
          'Physical',
          'Counted',
          'Sellable',
          'Physical in trays',
        ],
        numeric: [2, 3, 4, 5, 6, 7],
        rows,
      },
      {
        title: 'Cold storage movements',
        headers: [
          'Date',
          'Location',
          'Grade',
          'Direction',
          'Eggs',
          'Farm',
          'Purchased',
          'Dirty or stained',
          'Reference',
        ],
        numeric: [4, 5, 6, 7],
        rows: movements.map((r) => [
          r.moved_on,
          required(facilities.get(r.location_id)),
          required(names.get(r.grade_id)),
          r.direction === 'store' ? 'Sent' : 'Recovered',
          r.egg_count,
          r.farm_count,
          r.egg_count - r.farm_count,
          r.dirty_count,
          reference(r.id),
        ]),
      },
    ],
  };
}
