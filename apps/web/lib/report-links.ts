import {
  feedStockReportPath,
  feedStockReportPermissions,
} from './feed-stock-report';

export const reportLinks = [
  {
    title: 'Lay percentage',
    href: '/reports/lay',
    description:
      'Daily observations, missing counts and weighted hen-day rates.',
    any: ['flocks.read'],
    also: ['eggs.collection.read', 'farm.setup.read'],
  },
  {
    title: 'Sales and payments',
    href: '/reports/sales',
    description:
      'Egg and feed sales, receipts and overdue balances by customer.',
    any: ['receivables.read'],
  },
  {
    title: 'Tray activity',
    href: '/reports/trays',
    description:
      'Plastic issues, returns, adjustments and paper dispatches by customer.',
    any: ['trays.read'],
  },
  {
    title: 'Purchases and expenses',
    href: '/reports/spending',
    description: 'Date filters, category totals and original records.',
    any: ['purchases.read', 'expenses.read'],
  },
  {
    title: 'Egg production',
    href: '/reports/egg-production',
    description:
      'Period totals and daily breakdowns by shed, grade and quality.',
    any: ['eggs.collection.read'],
    also: ['farm.setup.read'],
  },
  {
    title: 'Flock mortality',
    href: '/reports/flock-mortality',
    description: 'Recorded losses by date, batch and shed.',
    any: ['flocks.read'],
    also: ['farm.setup.read'],
  },
  {
    title: 'Flock counts, mortality and hen-day',
    href: '/flocks',
    description:
      'Open a flock to view live counts, losses and hen-day production.',
    any: ['flocks.read'],
  },
  {
    title: 'Feed stock and costing',
    href: feedStockReportPath,
    description:
      'Current feed balances, period activity and recorded batch costs.',
    any: feedStockReportPermissions,
  },
  {
    title: 'Ingredient stock',
    href: '/ingredient-stock',
    description: 'Ingredient quantities and low-stock thresholds.',
    any: ['purchases.read'],
  },
  {
    title: 'Feed production and costing',
    href: '/feed-production',
    description: 'Production batches and ingredient cost breakdowns.',
    any: ['feed.production.read'],
  },
  {
    title: 'Feed distribution',
    href: '/feed-distribution',
    description: 'Mill stock, shed movements and returns.',
    any: ['feed.distribution.read'],
  },
  {
    title: 'Feed sales',
    href: '/feed-sales',
    description: 'External sales of finished feed.',
    any: ['feed.sales.read'],
  },
  {
    title: 'Egg stock and cold storage',
    href: '/egg-stock',
    description: 'Available and cold quantities by grade and source.',
    any: ['eggs.stock.read'],
  },
  {
    title: 'Egg sales',
    href: '/egg-sales',
    description: 'Posted egg sales and dispatch quantities.',
    any: ['eggs.sales.read'],
  },
  {
    title: 'Receivables',
    href: '/receivables',
    description:
      'Payment reminders, balances and receipts for egg and feed sales.',
    any: ['receivables.read'],
  },
  {
    title: 'Tray ledger',
    href: '/tray-ledger',
    description: 'Plastic balances, returns and paper tray dispatches.',
    any: ['trays.read'],
  },
] as const;

export type ReportLink = (typeof reportLinks)[number];

export function canReadReport(
  link: ReportLink,
  permissions: readonly string[],
) {
  return (
    link.any.some((code) => permissions.includes(code)) &&
    (!('also' in link) || link.also.every((code) => permissions.includes(code)))
  );
}

export const reportPermissions = [
  ...new Set(reportLinks.flatMap((link): readonly string[] => link.any)),
];
