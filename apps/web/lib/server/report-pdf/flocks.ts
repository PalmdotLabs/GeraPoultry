import { calculateHenDayProductionRate } from '@poultry/domain';
import { henDayQuerySchema } from '@poultry/validation';
import { flockViewTitle, resolveFlockView } from '../../flock-overview';
import { flockAge } from '../../shed-metrics';
import { readFlockOverview } from '../flock-overview';
import { readFlockLiveCounts, readFlockStages } from '../flock-details';
import { parseUuid, type AdministrativeContext } from '../admin-api';
import { optionalRange, periodLabel } from './period';
import {
  allPages,
  allRows,
  InvalidFilters,
  reference,
  required,
  type Filters,
  type Report,
  type Section,
} from './types';

export async function flockReport(
  { supabase: db, session }: AdministrativeContext,
  input: Filters,
  today: string,
): Promise<Report> {
  const setup = session.permissions.includes('farm.setup.read');
  const range = optionalRange(input);
  const canReadHistory = setup && session.roles.some((r) => r.code === 'admin');
  if (range && (input.date || (input.flock && !canReadHistory)))
    throw new InvalidFilters();
  const sheds = setup
    ? await allRows((s, e) =>
        db
          .from('sheds')
          .select('id,name', { count: 'exact' })
          .order('id')
          .range(s, e),
      )
    : [];
  const names = new Map(sheds.map((r) => [r.id, r.name]));
  if (input.flock) {
    const id = parseUuid(input.flock);
    const { data } = await db
      .from('flocks')
      .select('batch_code,arrival_date')
      .eq('id', id)
      .single();
    const flock = required(data);
    if (input.date) {
      const parsed = henDayQuerySchema.safeParse({
        shedId: input.shed,
        date: input.date,
        liveLayingHens:
          input.hens === undefined
            ? undefined
            : /^\d+$/.test(input.hens)
              ? Number(input.hens)
              : NaN,
      });
      if (!parsed.success) throw new InvalidFilters();
      const { date, shedId, liveLayingHens } = parsed.data;
      const result = await db
        .rpc('get_hen_day_tally', {
          p_flock_id: id,
          p_shed_id: shedId,
          p_collection_date: date,
        })
        .single();
      const tally = required(result.data);
      const rate =
        tally.eggs_laid != null && liveLayingHens !== undefined
          ? calculateHenDayProductionRate(tally.eggs_laid, liveLayingHens)
          : null;
      return {
        subtitle:
          flock.batch_code +
          '  ·  ' +
          (names.get(shedId) ?? shedId) +
          '  ·  ' +
          date,
        metrics: [
          ['Eggs laid', tally.eggs_laid ?? 'No collections'],
          ['Live laying hens', liveLayingHens ?? 'Missing'],
          [
            'Provisional hen-day rate',
            rate === null ? 'Unavailable' : rate.toFixed(2) + '%',
          ],
        ],
        note: 'This single-day preview uses the entered hen count. It does not save an observation.',
        sections: [],
      };
    }
    const { placements } = await readFlockLiveCounts(db, id);
    const stages = await readFlockStages(db, id, 1);
    const sections: Section[] = [
      {
        title: 'Current counts by shed',
        headers: ['Shed', 'Initially housed', 'Live birds'],
        numeric: [1, 2],
        rows: placements.map((r) => [
          names.get(r.shedId) ?? r.shedId,
          r.initialBirdCount,
          r.liveBirdCount,
        ]),
      },
    ];
    if (canReadHistory) {
      const history = await allRows((s, e) => {
        const q = db
          .from('flock_mortality')
          .select('id,shed_id,recorded_date,bird_count,corrected_bird_count', {
            count: 'exact',
          })
          .eq('flock_id', id)
          .order('recorded_date', { ascending: false })
          .order('id');
        if (range)
          q.gte('recorded_date', range.from).lte('recorded_date', range.to);
        return q.range(s, e);
      });
      sections.push({
        title: 'Mortality history',
        headers: ['Date', 'Shed', 'Original count', 'Birds lost', 'Reference'],
        numeric: [2, 3],
        rows: history.map((r) => [
          r.recorded_date,
          names.get(r.shed_id) ?? r.shed_id,
          r.bird_count,
          r.corrected_bird_count ?? r.bird_count,
          reference(r.id),
        ]),
      });
    }
    return {
      subtitle:
        flock.batch_code +
        '  ·  Arrival ' +
        flock.arrival_date +
        (range ? '  ·  Mortality ' + periodLabel(range) : ''),
      metrics: [
        ['Stage', stages[0]?.stage ?? 'Unset'],
        [
          'Live birds',
          placements.reduce((n, r) => n + BigInt(r.liveBirdCount), 0n),
        ],
      ],
      sections,
    };
  }
  const view = resolveFlockView(input.view);
  const breeds = setup
    ? await allRows((s, e) =>
        db
          .from('breeds')
          .select('id,name', { count: 'exact' })
          .order('id')
          .range(s, e),
      )
    : [];
  const breedNames = new Map(breeds.map((r) => [r.id, r.name]));
  const flocks = await allPages(async (offset) => {
    const { flocks, total } = await readFlockOverview(db, {
      page: offset / 50 + 1,
      view,
      today,
      arrivals: range,
      perPage: 50,
    });
    return { rows: flocks, total };
  });
  return {
    subtitle:
      flockViewTitle(view) +
      (range ? '  ·  Arrivals ' + periodLabel(range) : ''),
    metrics: [
      ['Flocks', flocks.length],
      ['Live birds', flocks.reduce((n, f) => n + f.liveBirdCount, 0n)],
    ],
    sections: [
      {
        title: 'Flock overview',
        headers: [
          'Batch',
          'Breed',
          'Arrival',
          'Age',
          'Stage',
          'Housed',
          'Live birds',
        ],
        numeric: [5, 6],
        rows: flocks.map((r) => [
          r.batchCode,
          breedNames.get(r.breedId) ?? r.breedId,
          r.arrivalDate,
          flockAge(
            {
              arrival_date: r.arrivalDate,
              age_at_arrival: r.ageAtArrival,
              age_unit: r.ageUnit,
            },
            today,
          ),
          r.currentStage,
          r.birdsHoused,
          r.liveBirdCount,
        ]),
      },
      {
        title: 'Shed allocations',
        headers: ['Batch', 'Shed', 'Live birds'],
        numeric: [2],
        rows: flocks.flatMap((r) =>
          r.placements.map((p) => [
            r.batchCode,
            names.get(p.shedId) ?? p.shedId,
            p.liveBirdCount,
          ]),
        ),
      },
    ],
  };
}
