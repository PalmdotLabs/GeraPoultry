export const feedStockReportPath = '/reports/feed-stock';

export const feedStockReportPermissions = [
  'purchases.read',
  'feed.production.read',
  'feed.distribution.read',
  'feed.sales.read',
] as const;

export const feedActivitySections = [
  {
    key: 'production',
    label: 'Production',
    permission: 'feed.production.read',
  },
  {
    key: 'movements',
    label: 'Transfers and returns',
    permission: 'feed.distribution.read',
  },
  { key: 'sales', label: 'Sales', permission: 'feed.sales.read' },
] as const;

export type FeedActivitySection = (typeof feedActivitySections)[number]['key'];

export function getFeedReportAccess(permissions: readonly string[]) {
  const sections = feedActivitySections.filter(({ permission }) =>
    permissions.includes(permission),
  );
  return {
    ingredients: permissions.includes('purchases.read'),
    finished: sections.length > 0,
    sections,
  };
}

export function feedSourceRecordId(value: string | string[] | undefined) {
  return typeof value === 'string' &&
    /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)
    ? value
    : undefined;
}
