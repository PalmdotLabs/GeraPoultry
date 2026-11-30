export const reportLinks = [
  {
    title: 'Purchases and expenses',
    href: '/reports/spending',
    description: 'Date filters, category totals and original records.',
    any: ['purchases.read', 'expenses.read'],
  },
  {
    title: 'Daily egg production',
    href: '/reports/egg-production',
    description: 'Daily totals by shed, grade and quality.',
    any: ['eggs.collection.read'],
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
    title: 'Ingredient stock',
    href: '/ingredient-purchases',
    description: 'Ingredient quantities, thresholds and purchase history.',
    any: ['purchases.read'],
  },
  {
    title: 'Feed production and costing',
    href: '/feed-production',
    description: 'Production batches and ingredient cost breakdowns.',
    any: ['feed.production.read'],
  },
  {
    title: 'Feed distribution and sales',
    href: '/feed-distribution',
    description: 'Mill stock, shed movements, returns and feed sales.',
    any: ['feed.distribution.read', 'feed.sales.read'],
  },
  {
    title: 'Egg stock and cold storage',
    href: '/egg-stock',
    description: 'Available and cold quantities by grade and source.',
    any: ['eggs.stock.read'],
  },
  {
    title: 'Egg sales, receivables and trays',
    href: '/egg-sales',
    description: 'Sales, due balances, payments and tray activity.',
    any: ['eggs.sales.read', 'receivables.read', 'trays.read'],
  },
];

export const reportPermissions = [
  ...new Set(reportLinks.flatMap((link) => link.any)),
];
