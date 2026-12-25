import { feedBatchIngredientSchema } from '@poultry/validation';
import {
  feedSourceRecordId,
  getFeedReportAccess,
} from '../../feed-stock-report';
import { formatFeed } from '../../shed-metrics';
import {
  readFeedMillFinishedStock,
  readFeedMillIngredients,
} from '../feed-mill-operations';
import { readFeedActivity } from '../feed-stock-report';
import { feedHistoryFilters, feedHistoryQueries } from '../feed-history';
import { dates, optionalRange, periodLabel } from './period';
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

async function millStock(db: Client): Promise<Section> {
  const stock = required(await readFeedMillFinishedStock(db));
  return {
    title: 'Current mill stock  ·  ' + formatFeed(stock.totalUnits),
    headers: ['Formula', 'Current stock'],
    numeric: [1],
    rows: stock.rows.map((r) => [r.name, formatFeed(r.units)]),
  };
}

export async function feedStock(
  db: Client,
  input: Filters,
  permissions: string[],
): Promise<Report> {
  const allowed = getFeedReportAccess(permissions);
  const range = dates(input);
  const sections: Section[] = [];
  const metrics: Report['metrics'] = [];
  if (allowed.ingredients) {
    const stock = required(await readFeedMillIngredients(db));
    sections.push({
      title: 'Ingredients  ·  ' + formatFeed(stock.totalUnits),
      headers: ['Ingredient', 'Current stock', 'Alert'],
      numeric: [1],
      rows: stock.rows.map((r) => [
        r.name,
        formatFeed(r.units),
        r.lowStock ? 'Low stock' : null,
      ]),
    });
  }
  if (allowed.finished) sections.push(await millStock(db));
  if (allowed.ingredients) sections.push(await purchases(db, range));
  for (const { key, label } of allowed.sections) {
    const activity = required(await readFeedActivity(db, range, key));
    metrics.push([
      key === 'production'
        ? 'Produced'
        : key === 'sales'
          ? 'Sold'
          : 'Transferred',
      formatFeed(activity.total),
    ]);
    const movements = key === 'movements';
    if (movements) metrics.push(['Returned', formatFeed(activity.returned)]);
    sections.push({
      title: label,
      headers: [
        'Date',
        'Formula',
        key === 'production'
          ? 'Formula version'
          : movements
            ? 'Shed'
            : 'Customer',
        'Quantity',
        movements ? 'Direction' : key === 'sales' ? 'Amount' : 'Posted cost',
        'Reference',
      ],
      numeric: [3],
      rows: activity.rows.map((r) => [
        r.date,
        r.formula,
        r.detail,
        formatFeed(r.units),
        r.direction ?? r.cost ?? null,
        reference(r.id),
      ]),
    });
  }
  return {
    subtitle: periodLabel(range),
    metrics,
    note: 'Stock balances reflect all posted activity.',
    sections,
  };
}

async function purchases(
  db: Client,
  range: ReturnType<typeof dates>,
): Promise<Section> {
  const rows = await allRows((start, end) =>
    db
      .from('ingredient_purchase_history')
      .select(
        'id,purchased_on,ingredient,supplier,quantity_kg,broker,material_cost,brokerage,purchase_cost',
        {
          count: 'exact',
        },
      )
      .gte('purchased_on', range.from)
      .lte('purchased_on', range.to)
      .order('purchased_on', { ascending: false })
      .order('id')
      .range(start, end),
  );
  return {
    title: 'Ingredient purchases',
    headers: [
      'Date',
      'Ingredient',
      'Supplier',
      'Received (kg)',
      'Material ₹',
      'Broker / fee ₹',
      'Stock cost ₹',
      'Reference',
    ],
    numeric: [3],
    rows: rows.map((r) => [
      r.purchased_on,
      r.ingredient,
      r.supplier,
      r.quantity_kg,
      r.material_cost,
      r.broker ? r.broker + ' / ' + r.brokerage : '—',
      r.purchase_cost,
      reference(required(r.id)),
    ]),
  };
}

export async function ingredients(db: Client, input: Filters): Promise<Report> {
  const range = optionalRange(input);
  const items = await allRows((start, end) =>
    db
      .from('feed_ingredient_stock')
      .select('id,name,quantity_kg,low_stock_kg,low_stock', { count: 'exact' })
      .order('low_stock', { ascending: false, nullsFirst: false })
      .order('name')
      .order('id')
      .range(start, end),
  );
  return {
    subtitle: range && 'Purchases  ·  ' + periodLabel(range),
    metrics: [
      ['Ingredients', items.length],
      ['Below threshold', items.filter((i) => i.low_stock).length],
    ],
    sections: [
      {
        title: 'Current balances (all dates)',
        headers: ['Ingredient', 'Available (kg)', 'Threshold (kg)', 'Alert'],
        numeric: [1, 2],
        rows: items.map((r) => [
          r.name,
          r.quantity_kg,
          r.low_stock_kg ?? 'Off',
          r.low_stock ? 'Low stock' : null,
        ]),
      },
      ...(range ? [await purchases(db, range)] : []),
    ],
  };
}

export async function production(db: Client, input: Filters): Promise<Report> {
  const range = optionalRange(input);
  const record = feedSourceRecordId(input.record);
  if (input.record && !record) throw new InvalidFilters();
  const batches = await allRows((start, end) => {
    const q = db
      .from('feed_batch_history')
      .select('*', { count: 'exact' })
      .order('produced_on', { ascending: false })
      .order('id');
    if (record) q.eq('id', record);
    if (range) q.gte('produced_on', range.from).lte('produced_on', range.to);
    return q.range(start, end);
  });
  return {
    subtitle: [periodLabel(range), record && reference(record)]
      .filter(Boolean)
      .join('  ·  '),
    sections: [
      await millStock(db),
      {
        title: 'Production batches',
        headers: [
          'Date',
          'Batch',
          'Formula',
          'Produced (kg)',
          'Ingredient cost',
          'Cost per kg',
        ],
        numeric: [3, 4, 5],
        rows: batches.map((r) => [
          r.produced_on,
          reference(r.id),
          r.name + ' · v' + r.version,
          r.produced_kg,
          '₹' + r.ingredient_cost,
          '₹' + r.cost_per_kg,
        ]),
      },
      {
        title: 'Ingredient cost breakdown',
        headers: ['Batch', 'Ingredient', 'Quantity (kg)', 'Unit cost', 'Cost'],
        numeric: [2, 3, 4],
        rows: batches.flatMap((r) =>
          feedBatchIngredientSchema
            .parse(r.ingredient_snapshot)
            .map((line) => [
              reference(r.id),
              line.ingredientName,
              line.quantityKg,
              '₹' + line.unitCost,
              '₹' + line.cost,
            ]),
        ),
      },
    ],
  };
}

export async function feedHistory(
  db: Client,
  input: Filters,
  sales: boolean,
): Promise<Report> {
  const filters = feedHistoryFilters(input);
  const { from, to, recipe, party, record } = filters;
  if (filters.invalid || (input.record && !record) || (record && (from || to)))
    throw new InvalidFilters();
  const subtitle = record
    ? reference(record)
    : [
        from && 'From ' + from,
        to && 'Through ' + to,
        recipe && 'Formula contains ' + recipe,
        party && (sales ? 'Customer' : 'Shed') + ' contains ' + party,
      ]
        .filter(Boolean)
        .join('  ·  ') || 'All dates';
  const queries = () => feedHistoryQueries(db, filters, true);
  if (sales) {
    const rows = await allRows((start, end) =>
      queries().salesQuery.range(start, end),
    );
    return {
      subtitle,
      sections: [
        {
          title: 'Finished feed sales',
          headers: [
            'Date',
            'Customer',
            'Formula',
            'Quantity (kg)',
            'Price per kg',
            'Amount',
            'Terms',
            'Due',
            'Sale',
          ],
          numeric: [3, 4, 5],
          rows: rows.map((r) => [
            r.sold_on,
            r.customer_name,
            r.formula_name,
            r.quantity_kg,
            '₹' + r.unit_price,
            '₹' + r.total_amount,
            r.payment_terms,
            r.due_on,
            reference(r.id),
          ]),
        },
      ],
    };
  }
  const sections = [await millStock(db)];
  if (!record) {
    const summary = await allRows((start, end) =>
      db
        .from('feed_shed_summary')
        .select('*', { count: 'exact' })
        .order('shed_name')
        .order('formula_name')
        .order('shed_id')
        .order('formula_id')
        .range(start, end),
    );
    sections.push({
      title: 'Net issued to sheds across all dates (assumed consumed)',
      headers: [
        'Shed',
        'Formula',
        'Transferred (kg)',
        'Returned (kg)',
        'Net issued (kg)',
      ],
      numeric: [2, 3, 4],
      rows: summary.map((r) => [
        r.shed_name,
        r.formula_name,
        r.transferred_kg,
        r.returned_kg,
        r.net_transferred_kg,
      ]),
    });
  }
  const rows = await allRows((start, end) =>
    queries().movementQuery.range(start, end),
  );
  sections.push({
    title: 'Feed movements',
    headers: [
      'Date',
      'Shed',
      'Formula',
      'Direction',
      'Quantity (kg)',
      'Reference',
    ],
    numeric: [4],
    rows: rows.map((r) => [
      r.moved_on,
      r.shed_name,
      r.formula_name,
      r.direction,
      r.quantity_kg,
      reference(r.id),
    ]),
  });
  return { subtitle, sections };
}
