import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@poultry/types';
import { flockListSchema, eggCollectionListSchema } from '@poultry/validation';
import { AdministrativeHttpError, mapRpcError } from './admin-api';

type Client = SupabaseClient<Database>;

export const listPageSize = 50;

export function farmListPage(input: string | string[] | undefined) {
  const page =
    typeof input === 'string' && /^\d+$/.test(input) ? Number(input) : 1;
  return page > 0 && Number.isSafeInteger(page * listPageSize) ? page : 1;
}

function pageRange(page: number, perPage: number) {
  const start = (page - 1) * perPage;
  const end = start + perPage - 1;
  if (!Number.isSafeInteger(end)) {
    throw new AdministrativeHttpError(
      400,
      'VALIDATION_ERROR',
      'The page is out of range.',
    );
  }
  return { start, end };
}

export async function listFlocks(
  supabase: Client,
  { page, perPage = listPageSize }: { page: number; perPage?: number },
) {
  const { start, end } = pageRange(page, perPage);
  const { data, count, error } = await supabase
    .from('flocks')
    .select(
      'id,batchCode:batch_code,breedId:breed_id,arrivalDate:arrival_date,ageAtArrival:age_at_arrival,ageUnit:age_unit,birdsHoused:birds_housed,placements:flock_placements(shedId:shed_id,birdCount:bird_count)',
      { count: 'exact' },
    )
    .order('arrival_date', { ascending: false })
    .order('id')
    .order('shed_id', { referencedTable: 'placements' })
    .range(start, end);
  let total = count;
  if (error) {
    if (error.code !== 'PGRST103') throw mapRpcError(error);
    const remaining = await supabase
      .from('flocks')
      .select('id', { count: 'exact', head: true });
    if (remaining.error) throw mapRpcError(remaining.error);
    total = remaining.count;
  }
  return flockListSchema.parse({
    flocks: data ?? [],
    page,
    perPage,
    total,
  });
}

const eggCollectionColumns =
  'id,collectionDate:collection_date,shedId:shed_id,flockId:flock_id,shift,gradeId:grade_id,goodEggCount:good_egg_count,crackedEggCount:cracked_egg_count,dirtyEggCount:dirty_egg_count,totalEggCount:total_egg_count';

export type EggCollectionSource = { date: string; shed: string; grade: string };
type ListOptions = {
  page: number;
  perPage?: number;
  source?: EggCollectionSource;
};

export async function listEggCollections(
  supabase: Client,
  options: ListOptions,
) {
  const { list } = await readEggCollectionPage(supabase, options, false);
  return list;
}

export async function readEggCollectionPage(
  supabase: Client,
  { page, perPage = listPageSize, source }: ListOptions,
  includeNames: boolean,
) {
  const { start, end } = pageRange(page, perPage);
  const table = supabase.from('egg_collections');
  const query = includeNames
    ? table.select(
        `${eggCollectionColumns},shed:sheds(name),grade:egg_grades(name)`,
        { count: 'exact' },
      )
    : table.select(eggCollectionColumns, { count: 'exact' });
  if (source)
    query
      .eq('collection_date', source.date)
      .eq('shed_id', source.shed)
      .eq('grade_id', source.grade);
  const { data, count, error } = await query
    .order('collection_date', { ascending: false })
    .order('id')
    .range(start, end);
  let total = count;
  if (error) {
    if (error.code !== 'PGRST103') throw mapRpcError(error);
    const countQuery = supabase
      .from('egg_collections')
      .select('id', { count: 'exact', head: true });
    if (source)
      countQuery
        .eq('collection_date', source.date)
        .eq('shed_id', source.shed)
        .eq('grade_id', source.grade);
    const remaining = await countQuery;
    if (remaining.error) throw mapRpcError(remaining.error);
    total = remaining.count;
  }
  const shedNames = new Map<string, string>();
  const gradeNames = new Map<string, string>();
  type JoinedNames = {
    shed?: { name: string } | null;
    grade?: { name: string } | null;
  };
  const collections = (data ?? []).map((row) => {
    const { shed, grade, ...collection }: typeof row & JoinedNames = row;
    if (shed) shedNames.set(row.shedId, shed.name);
    if (grade) gradeNames.set(row.gradeId, grade.name);
    return collection;
  });
  const list = eggCollectionListSchema.parse({
    collections,
    page,
    perPage,
    total,
  });
  return { list, shedNames, gradeNames };
}

export async function listFarmSetup(
  supabase: Client,
  kind: 'breeds' | 'sheds' | 'egg_grades',
) {
  const { data, error } = await supabase
    .from(kind)
    .select('id,name')
    .order('name')
    .order('id');
  if (error) throw mapRpcError(error);
  return data;
}
