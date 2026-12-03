export const shedActions = [
  {
    id: 'transfer',
    title: 'Transfer birds',
    description: 'Move birds from one shed to another.',
    permission: 'flocks.movement.create',
    requiresFlock: true,
  },
  {
    id: 'feed',
    title: 'Transfer or return feed',
    description: 'Send feed from the mill or return unused feed.',
    permission: 'feed.distribution.create',
    requiresFlock: false,
  },
  {
    id: 'eggs',
    title: 'Record egg collection',
    description: 'Enter counts by shift, grade and quality.',
    permission: 'eggs.collection.create',
    requiresFlock: false,
  },
  {
    id: 'vaccination',
    title: 'Record vaccination',
    description: 'Record a shed vaccination or a dose for a flock in the shed.',
    permission: 'flocks.vaccination.create',
    requiresFlock: false,
  },
  {
    id: 'mortality',
    title: 'Record mortality',
    description: 'Record a bird loss against a flock in this shed.',
    permission: 'flocks.mortality.create',
    requiresFlock: true,
  },
  {
    id: 'stage',
    title: 'Update flock stage',
    description:
      'Record a stage for the selected flock, including birds in other sheds.',
    permission: 'flocks.stage.create',
    requiresFlock: true,
  },
  {
    id: 'arrival',
    title: 'Register flock',
    description: 'Record a new batch and its initial shed placements.',
    permission: 'flocks.create',
    requiresFlock: false,
  },
] as const;

export type ShedAction = (typeof shedActions)[number]['id'];

export function availableShedActions(permissions: readonly string[]) {
  if (!permissions.includes('farm.setup.read')) return [];
  return shedActions.filter(
    (action) =>
      permissions.includes(action.permission) &&
      ((!action.requiresFlock && action.id !== 'vaccination') ||
        permissions.includes('flocks.read')),
  );
}

export function shedOperationHref(
  {
    operation,
    shed,
    batch,
    scope,
  }: {
    operation?: ShedAction;
    shed?: string;
    batch?: string;
    scope?: 'shed' | 'flock';
  },
  range?: { from: string; to: string } | null,
) {
  const params = new URLSearchParams();
  if (operation) params.set('operation', operation);
  if (shed) params.set('shed', shed);
  if (batch) params.set('batch', batch);
  if (scope) params.set('scope', scope);
  if (range) {
    params.set('from', range.from);
    params.set('to', range.to);
  }
  return params.size ? `/sheds/operations?${params}` : '/sheds/operations';
}
