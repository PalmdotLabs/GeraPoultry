import type { Session } from '@poultry/api-client';
import {
  entries,
  reports,
  allowed,
  type Entry,
  type Report,
} from './operations';
export const tabLabels = { work: 'Work', overview: 'Overview' };
export type Tab = keyof typeof tabLabels;
export type Task =
  | Report
  | ReturnType<
      typeof employeeHome
    >['workGroups'][number]['actions'][number]['task']
  | 'eggHistory'
  | 'eggStock'
  | 'flockCounts';

// Keep the rendered task list and the account permission summary in sync.
export function employeeHome(
  permissions: Session['permissions'],
  isAdmin = false,
) {
  const canReadFlocks = permissions.includes('flocks.read');
  const canRecordVaccinations = permissions.includes(
    'flocks.vaccination.create',
  );
  const canReadSetup = permissions.includes('farm.setup.read');
  const canReadCollections = permissions.includes('eggs.collection.read');
  const canReadStock = permissions.includes('eggs.stock.read');
  const canMoveStock = permissions.includes('eggs.stock.move');
  const canCollect =
    canReadSetup && permissions.includes('eggs.collection.create');
  const canRecordFeed = permissions.includes('feed.production.create');
  const canMoveFeed = permissions.includes('feed.distribution.create');
  const canRegisterFlock =
    canReadSetup && permissions.includes('flocks.create');
  const canRecordShedVaccination =
    canReadFlocks && canReadSetup && canRecordVaccinations;
  const canRecordLoss =
    canReadFlocks && permissions.includes('flocks.mortality.create');
  const canMoveBirds =
    canReadFlocks &&
    canReadSetup &&
    permissions.includes('flocks.movement.create');
  const reportViews = (Object.keys(reports) as Report[]).filter((v) =>
    allowed(v, permissions),
  );
  const actions = (tasks: Entry[]) =>
    tasks.map((task) => ({
      task,
      title: entries[task],
      enabled: allowed(task, permissions),
    }));
  const workGroups = [
    {
      label: 'Eggs',
      actions: [
        {
          title: 'Record egg collection',
          task: 'eggCollection',
          enabled: canCollect,
        },
        { title: 'Cold storage', task: 'eggStorage', enabled: canMoveStock },
      ],
    },
    {
      label: 'Birds & health',
      actions: [
        { title: 'Record bird loss', task: 'birdLoss', enabled: canRecordLoss },
        { title: 'Move birds', task: 'birdMovement', enabled: canMoveBirds },
        {
          title: 'Record shed vaccination',
          task: 'shedVaccination',
          enabled: canRecordShedVaccination,
        },
        {
          title: 'Register flock arrival',
          task: 'flockArrival',
          enabled: canRegisterFlock,
        },
      ],
    },
    {
      label: 'Feed mill',
      actions: [
        {
          title: 'Record feed batch',
          task: 'feedProduction',
          enabled: canRecordFeed,
        },
        {
          title: 'Send feed to shed',
          task: 'feedTransfer',
          enabled: canMoveFeed,
        },
        {
          title: 'Return feed to mill',
          task: 'feedReturn',
          enabled: canMoveFeed,
        },
      ],
    },
    {
      label: 'Purchases',
      actions: actions([
        'ingredient',
        'medicine',
        'vaccine',
        'eggPurchase',
        'paper',
      ]),
    },
    {
      label: 'Finance and reports',
      actions: [
        {
          task: 'brokerLedger',
          title: 'Brokers and payments',
          enabled:
            permissions.includes('brokers.read') ||
            permissions.includes('brokers.manage'),
        },
        {
          task: 'customerLedger',
          title: 'Sales and payment history',
          enabled: permissions.includes('receivables.read'),
        },
        {
          task: 'materialLedger',
          title: 'Ingredient purchase report',
          enabled: permissions.includes('purchases.read'),
        },
        {
          task: 'financeChanges',
          title: 'Review financial corrections',
          enabled: permissions.includes('admin.access') && isAdmin,
        },
      ],
    },
    {
      label: 'Sales and payments',
      actions: actions(['eggSale', 'feedSale', 'payment', 'tray', 'expense']),
    },
  ] as const;
  const canWork = workGroups.some(({ actions }) =>
    actions.some(({ enabled }) => enabled),
  );
  const canOverview =
    canReadCollections ||
    canReadFlocks ||
    canReadStock ||
    reportViews.length > 0;
  const destinations: Tab[] = [];
  if (canWork || !canOverview) destinations.push('work');
  if (canOverview) destinations.push('overview');
  return {
    canReadFlocks,
    canReadSetup,
    canReadCollections,
    canReadStock,
    canMoveStock,
    canReadHenDay: canReadFlocks && canReadCollections,
    canChangeStage:
      canReadFlocks && permissions.includes('flocks.stage.create'),
    canLinkChicks: canReadFlocks && permissions.includes('purchases.create'),
    canCollect,
    canRecordVaccinations,
    canMoveFeed,
    canRecordFeed,
    canRegisterFlock,
    canSetInitialStage:
      canRegisterFlock && permissions.includes('flocks.stage.create'),
    canIncludeChicks:
      canRegisterFlock && permissions.includes('purchases.create'),
    canRecordShedVaccination,
    canMoveBirds,
    canRecordLoss,
    canOverview,
    canWork,
    workGroups,
    reportViews,
    destinations,
  };
}
