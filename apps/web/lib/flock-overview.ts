export const flockViews = ['current', 'past', 'upcoming'] as const;

export type FlockView = (typeof flockViews)[number];

export type FlockOverviewRow = {
  id: string;
  batchCode: string;
  breedId: string;
  arrivalDate: string;
  ageAtArrival: number;
  ageUnit: string;
  birdsHoused: number;
  placements: {
    shedId: string;
    liveBirdCount: number;
  }[];
  stages: {
    id: string;
    stage: string;
    recorded_at: string;
  }[];
};

export function resolveFlockView(
  input: string | string[] | undefined,
): FlockView {
  return input === 'past' || input === 'upcoming' ? input : 'current';
}

export function flockViewTitle(view: FlockView) {
  switch (view) {
    case 'past':
      return 'Past flocks';
    case 'upcoming':
      return 'Upcoming flocks';
    default:
      return 'Current flocks';
  }
}

export function flockHref(view: FlockView, page = 1) {
  const params = new URLSearchParams();
  if (view !== 'current') params.set('view', view);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return `/flocks${query ? `?${query}` : ''}`;
}

export function toFlockOverview(rows: FlockOverviewRow[]) {
  return rows.map(({ placements, stages, ...flock }) => {
    const currentPlacements = placements.filter(
      ({ liveBirdCount }) => liveBirdCount > 0,
    );
    return {
      ...flock,
      currentStage: stages[0]?.stage ?? null,
      liveBirdCount: currentPlacements.reduce(
        (total, { liveBirdCount }) => total + BigInt(liveBirdCount),
        0n,
      ),
      placements: currentPlacements,
    };
  });
}
