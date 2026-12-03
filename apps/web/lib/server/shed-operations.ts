import 'server-only';

import type { AuthenticatedSession } from './session-context';
import { currentFarmDate, resolveReportRange } from './report-date';

type Client = AuthenticatedSession['supabase'];
export type ShedQuery = {
  from?: string | string[];
  to?: string | string[];
  section?: string | string[];
  page?: string | string[];
  activity?: string | string[];
};
export type ShedRange = { from: string; to: string };

export function shedDateRange(query: ShedQuery) {
  const today = currentFarmDate();
  const weekStart = new Date(today + 'T00:00:00Z');
  weekStart.setUTCDate(weekStart.getUTCDate() - 6);
  const defaults = { from: weekStart.toISOString().slice(0, 10), to: today };
  const parsed = resolveReportRange(
    query.from === undefined && query.to === undefined ? defaults : query,
  );
  return {
    today,
    defaults,
    range:
      parsed.from && parsed.to && parsed.valid
        ? { from: parsed.from, to: parsed.to }
        : null,
  };
}

const pageSize = 500;

async function readAll<T>(
  query: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = [];
  while (true) {
    const { data, error } = await query(
      rows.length,
      rows.length + pageSize - 1,
    );
    if (error || !data) throw new Error('Unable to load shed records.');
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export function readSheds(client: Client) {
  return readAll((from, to) =>
    client
      .from('sheds')
      .select('id,name')
      .order('name')
      .order('id')
      .range(from, to),
  );
}

export function readShedBirds(client: Client, id?: string) {
  const query = () =>
    client
      .from('flock_placements')
      .select(
        'shed_id,flock_id,bird_count,live_bird_count,flocks(batch_code,arrival_date,age_at_arrival,age_unit,breeds(name))',
      )
      .order('shed_id')
      .order('flock_id');
  return readAll((from, to) => {
    const selected = query();
    return (
      id ? selected.eq('shed_id', id) : selected.gt('live_bird_count', 0)
    ).range(from, to);
  });
}

export function readShedFeed(client: Client, dates: ShedRange, id?: string) {
  return readAll((from, to) => {
    const query = client
      .from('feed_shed_movements')
      .select(
        'id,shed_id,formula_id,feed_formulas(name),quantity_kg::text,direction,moved_on',
      )
      .gte('moved_on', dates.from)
      .lte('moved_on', dates.to)
      .order('moved_on', { ascending: false })
      .order('id');
    return (id ? query.eq('shed_id', id) : query).range(from, to);
  });
}

export function readShedEggs(client: Client, dates: ShedRange, id?: string) {
  return readAll((from, to) => {
    const query = client
      .from('egg_collections')
      .select(
        'id,shed_id,flock_id,shift,collection_date,grade_id,egg_grades(name),good_egg_count,cracked_egg_count,dirty_egg_count,total_egg_count',
      )
      .gte('collection_date', dates.from)
      .lte('collection_date', dates.to)
      .order('collection_date', { ascending: false })
      .order('id');
    return (id ? query.eq('shed_id', id) : query).range(from, to);
  });
}

export async function readShedLosses(
  client: Client,
  dates: ShedRange,
  id?: string,
) {
  const rows = await readAll((from, to) => {
    const query = client
      .from('flock_mortality')
      .select('shed_id,flock_id,recorded_date,bird_count,corrected_bird_count')
      .gte('recorded_date', dates.from)
      .lte('recorded_date', dates.to)
      .order('recorded_date', { ascending: false })
      .order('shed_id')
      .order('flock_id')
      .order('id');
    return (id ? query.eq('shed_id', id) : query).range(from, to);
  });
  return rows.map(({ corrected_bird_count, bird_count, ...row }) => ({
    ...row,
    bird_count: corrected_bird_count ?? bird_count,
  }));
}

export function readShedMovements(
  client: Client,
  dates: ShedRange,
  id: string,
) {
  return readAll((from, to) =>
    client
      .from('flock_movements')
      .select(
        'id,flock_id,bird_count,source_shed_id,destination_shed_id,movement_date',
      )
      .or(`source_shed_id.eq.${id},destination_shed_id.eq.${id}`)
      .gte('movement_date', dates.from)
      .lte('movement_date', dates.to)
      .order('movement_date', { ascending: false })
      .order('id')
      .range(from, to),
  );
}

export function readShedVaccinations(
  client: Client,
  dates: ShedRange,
  id: string,
) {
  return readAll((from, to) =>
    client
      .from('vaccinations')
      .select(
        'id,flock_id,vaccination_date,remarks,vaccines(name),vaccine_schedules(dose_label)',
      )
      .eq('shed_id', id)
      .gte('vaccination_date', dates.from)
      .lte('vaccination_date', dates.to)
      .order('vaccination_date', { ascending: false })
      .order('id')
      .range(from, to),
  );
}

export async function readShedFlockHealth(
  client: Client,
  ids: string[],
  today: string,
  stages: boolean,
) {
  const result = new Map<
    string,
    {
      stage: string | undefined;
      doses: Awaited<ReturnType<typeof readDoses>>;
    }
  >();
  for (let index = 0; index < ids.length; index += 10) {
    await Promise.all(
      ids.slice(index, index + 10).map(async (id) => {
        const [doses, stage] = await Promise.all([
          readDoses(client, id, today),
          stages
            ? client
                .from('flock_stages')
                .select('stage')
                .eq('flock_id', id)
                .order('recorded_at', { ascending: false })
                .order('id', { ascending: false })
                .limit(1)
                .maybeSingle()
            : null,
        ]);
        if (stage?.error) throw new Error('Unable to load flock stages.');
        result.set(id, { stage: stage?.data?.stage, doses });
      }),
    );
  }
  return result;
}

async function readDoses(client: Client, id: string, today: string) {
  return readAll((from, to) =>
    client
      .rpc('get_flock_vaccine_schedule', {
        p_flock_id: id,
        p_as_of: today,
      })
      .order('due_date')
      .order('id')
      .range(from, to),
  );
}

export async function readShedData<T>(
  promise: Promise<T>,
): Promise<T | 'error'> {
  try {
    return await promise;
  } catch {
    return 'error';
  }
}

export async function readShedActivity(
  supabase: Client,
  permissions: string[],
  dates: ShedRange | null,
  id?: string,
) {
  const flock = permissions.includes('flocks.read');
  const feed = permissions.includes('feed.distribution.read');
  const eggs = permissions.includes('eggs.collection.read');
  const [birds, feedRows, eggRows, losses, movements, vaccinations] =
    await Promise.all([
      flock ? readShedData(readShedBirds(supabase, id)) : null,
      feed && dates ? readShedData(readShedFeed(supabase, dates, id)) : null,
      eggs && dates ? readShedData(readShedEggs(supabase, dates, id)) : null,
      flock && dates ? readShedData(readShedLosses(supabase, dates, id)) : null,
      flock && dates && id
        ? readShedData(readShedMovements(supabase, dates, id))
        : null,
      flock && dates && id
        ? readShedData(readShedVaccinations(supabase, dates, id))
        : null,
    ]);
  return {
    birds,
    feed: feedRows,
    eggs: eggRows,
    losses,
    movements,
    vaccinations,
  };
}

export type BirdRow = Awaited<ReturnType<typeof readShedBirds>>[number];
export type FeedRow = Awaited<ReturnType<typeof readShedFeed>>[number];
export type EggRow = Awaited<ReturnType<typeof readShedEggs>>[number];
export type LossRow = Awaited<ReturnType<typeof readShedLosses>>[number];
export type DoseGroups = Awaited<ReturnType<typeof readShedFlockHealth>>;
export type Shed = Awaited<ReturnType<typeof readSheds>>[number];

export type ShedActivity = Awaited<ReturnType<typeof readShedActivity>>;
