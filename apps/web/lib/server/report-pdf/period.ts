import {
  activityReportSchema,
  eggProductionReportSchema,
  flockMortalityReportSchema,
  layReportSchema,
  spendingReportSchema,
} from '@poultry/validation';
import { feedSourceRecordId } from '../../feed-stock-report';
import { resolveReportRange } from '../report-date';
import {
  resolveSpendingFilters,
  spendingCategoryName,
  purchaseReportCategories,
} from '../spending-report';
import {
  allPages,
  InvalidFilters,
  reference,
  required,
  type Client,
  type Filters,
  type Report,
} from './types';

export function dates(input: Filters) {
  const { from, to, valid } = resolveReportRange(input);
  if (!valid || !from || !to) throw new InvalidFilters();
  return { from, to };
}

export function optionalRange({ from, to }: Filters) {
  if (from === undefined && to === undefined) return;
  if (!from || !to) throw new InvalidFilters();
  return dates({ from, to });
}

export function periodLabel(range: ReturnType<typeof optionalRange>) {
  return range ? range.from + ' to ' + range.to : 'All dates';
}

// Aggregate values are for the entire period. A change between pages
// invalidates the export, so never add the repeated totals together.
async function periodRows<T extends { entries: unknown[] }>(
  read: (offset: number) => Promise<T>,
  count: (page: T) => string | number,
) {
  const first = await read(0);
  const summary = (page: T) => JSON.stringify({ ...page, entries: undefined });
  const baseline = summary(first);
  const rows = await allPages<T['entries'][number]>(async (offset) => {
    const page = offset ? await read(offset) : first;
    if (offset && summary(page) !== baseline)
      throw new Error('Report changed during download');
    return { rows: page.entries, total: Number(count(page)) };
  });
  return { first, rows };
}

export async function periodReport(
  db: Client,
  kind:
    | 'egg-production'
    | 'flock-mortality'
    | 'lay'
    | 'sales'
    | 'trays'
    | 'spending',
  input: Filters,
): Promise<Report> {
  const { from, to } = dates(input);
  const period = periodLabel({ from, to });
  const args = (p_offset: number) => ({ p_from: from, p_to: to, p_offset });
  switch (kind) {
    case 'egg-production': {
      const { first, rows } = await periodRows(
        async (offset) => {
          const { data } = await db
            .rpc('get_egg_production_report', args(offset))
            .single();
          return eggProductionReportSchema.parse(data);
        },
        (r) => r.row_count,
      );
      return {
        subtitle: period,
        metrics: [
          ['Good', first.good_egg_count],
          ['Cracked or broken', first.cracked_egg_count],
          ['Dirty or stained', first.dirty_egg_count],
          ['Total eggs', first.total_egg_count],
        ],
        sections: [
          {
            title: 'Daily production by shed and grade',
            headers: [
              'Date',
              'Shed',
              'Grade',
              'Good',
              'Cracked or broken',
              'Dirty or stained',
              'Total eggs',
            ],
            numeric: [3, 4, 5, 6],
            rows: rows.map((r) => [
              r.collection_date,
              r.shed_name,
              r.grade_name,
              r.good_egg_count,
              r.cracked_egg_count,
              r.dirty_egg_count,
              r.total_egg_count,
            ]),
          },
        ],
      };
    }
    case 'flock-mortality': {
      const { first, rows } = await periodRows(
        async (offset) => {
          const { data } = await db
            .rpc('get_flock_mortality_report', args(offset))
            .single();
          return flockMortalityReportSchema.parse(data);
        },
        (r) => r.row_count,
      );
      return {
        subtitle: period,
        metrics: [['Birds lost', first.birds_lost]],
        sections: [
          {
            title: 'Daily losses by flock and shed',
            headers: ['Date', 'Batch', 'Shed', 'Birds lost'],
            numeric: [3],
            rows: rows.map((r) => [
              r.recorded_date,
              r.batch_code,
              r.shed_name,
              r.birds_lost,
            ]),
          },
        ],
      };
    }
    case 'lay': {
      const [flock, shed] = input.pair?.split('/') ?? [];
      if (
        !feedSourceRecordId(flock) ||
        !feedSourceRecordId(shed) ||
        input.pair !== flock + '/' + shed
      )
        throw new InvalidFilters();
      const { first, rows } = await periodRows(
        async (offset) => {
          const { data } = await db.rpc('lay_report', {
            ...args(offset),
            p_flock: flock,
            p_shed: shed,
          });
          const r = layReportSchema.parse(data);
          return {
            ...r,
            entries: required(r.entries),
            count: required(r.count),
          };
        },
        (r) => r.count,
      );
      const placement = required(
        first.choices.find((c) => c.flock === flock && c.shed === shed),
      );
      return {
        subtitle: period + '  ·  ' + placement.label,
        metrics: [
          [
            'Period lay rate',
            first.rate == null ? 'Unavailable' : first.rate + '%',
          ],
          ['Missing counts', required(first.missing)],
          ['Zero counts', required(first.zero)],
          ['Missing collections', required(first.noCollection)],
        ],
        note: 'The period rate uses attributed eggs and observed hen-days. Shed-only eggs are excluded.',
        sections: [
          {
            title: 'Daily observations',
            headers: [
              'Date',
              'Flock eggs',
              'Shed-only eggs',
              'Live laying hens',
              'Lay rate',
            ],
            numeric: [1, 2, 3, 4],
            rows: rows.map((r) => [
              r.day,
              r.eggs ?? 'Missing',
              r.unassigned,
              r.hens ?? 'Missing',
              r.rate === null ? null : r.rate + '%',
            ]),
          },
        ],
      };
    }
    case 'sales':
    case 'trays': {
      const customer = feedSourceRecordId(input.customer);
      if (input.customer && !customer) throw new InvalidFilters();
      const { first, rows } = await periodRows(
        async (offset) => {
          const { data } = await db.rpc('ledger_report', {
            ...args(offset),
            p_kind: kind,
            p_customer: (customer ?? null) as string,
          });
          return activityReportSchema.parse(data);
        },
        (r) => r.count,
      );
      const name = customer
        ? required(first.choices.find((c) => c.id === customer)).name
        : 'All customers';
      const sales = kind === 'sales';
      return {
        subtitle: period + '  ·  ' + name,
        metrics: first.summary.flatMap((label, i): [string, string][] =>
          i % 2
            ? []
            : [[label, (sales ? '₹' : '') + required(first.summary[i + 1])]],
        ),
        note: sales
          ? 'Sales use sale dates and payments use receipt dates. Current outstanding and overdue balances include all dates.'
          : 'Current plastic balances include all dates. Paper trays are disposable.',
        sections: [
          {
            title: 'Customer activity',
            headers: [
              'Date',
              'Customer',
              'Activity',
              ...(sales
                ? ['Amount', 'Due', 'Unpaid now']
                : ['Plastic change', 'Paper out']),
              'Reference',
            ],
            numeric: sales ? [3, 5] : [3, 4],
            rows: rows.map((r) => [
              r.day,
              r.customer,
              r.kind + ('remarks' in r && r.remarks ? '\n' + r.remarks : ''),
              ...('amount' in r
                ? [
                    '₹' + r.amount,
                    r.due_on,
                    r.outstanding === null ? null : '₹' + r.outstanding,
                    reference(r.id) +
                      (r.sale_id !== r.id
                        ? '\nSale ' + reference(r.sale_id)
                        : ''),
                  ]
                : [r.plastic, r.paper, reference(r.id)]),
            ]),
          },
        ],
      };
    }
    case 'spending': {
      const { filters } = resolveSpendingFilters(input);
      if (!filters) throw new InvalidFilters();
      const { category } = filters;
      const { first, rows } = await periodRows(
        async (offset) => {
          const { data } = await db
            .rpc('get_spending_report', {
              ...args(offset),
              p_category: category,
            })
            .single();
          return spendingReportSchema.parse(data);
        },
        (r) => r.entry_count,
      );
      let name =
        purchaseReportCategories.find((c) => c.id === category)?.name ??
        'All categories';
      if (category.startsWith('expense:')) {
        const { data } = await db
          .from('expense_categories')
          .select('name')
          .eq('id', category.slice(8))
          .single();
        name = spendingCategoryName(category, required(data).name);
      }
      return {
        subtitle: period + '  ·  ' + name,
        metrics: [
          ['Total spending', '₹' + first.total_amount],
          ['Matching records', first.entry_count],
        ],
        sections: [
          {
            title: 'Spending by category',
            headers: ['Category', 'Records', 'Amount'],
            numeric: [1, 2],
            rows: first.categories.map((r) => [
              spendingCategoryName(r.category_key, r.category_name),
              r.entry_count,
              '₹' + r.amount,
            ]),
          },
          {
            title: 'Source records',
            headers: ['Date', 'Category', 'Record', 'Supplier', 'Amount'],
            numeric: [4],
            rows: rows.map((r) => [
              r.entry_date,
              spendingCategoryName(r.category_key, r.category_name),
              r.description + '\n' + reference(r.record_id),
              r.record_type === 'ingredient' && r.remarks
                ? r.supplier + '\n' + r.remarks
                : r.supplier,
              '₹' + r.amount,
            ]),
          },
        ],
      };
    }
  }
}
