import { reportDateSchema } from '@poultry/validation';
import type { AuthenticatedSession } from './session-context';
import { feedSourceRecordId } from '../feed-stock-report';

export function feedHistoryFilters(
  query: Record<string, string | string[] | undefined>,
) {
  const record = feedSourceRecordId(query.record);
  const from = reportDateSchema.safeParse(query.from).data;
  const to = reportDateSchema.safeParse(query.to).data;
  const recipe =
    typeof query.recipe === 'string' ? query.recipe.trim().slice(0, 120) : '';
  const party =
    typeof query.party === 'string' ? query.party.trim().slice(0, 120) : '';
  const invalid = !!(
    (query.from && !from) ||
    (query.to && !to) ||
    (from && to && from > to)
  );

  return { record, from, to, recipe, party, invalid };
}

export function feedHistoryQueries(
  supabase: AuthenticatedSession['supabase'],
  filters: ReturnType<typeof feedHistoryFilters>,
  exact = false,
) {
  const { record, from, to, recipe, party } = filters;
  const options = exact ? { count: 'exact' as const } : {};
  const movementQuery = supabase
    .from('feed_shed_history')
    .select('*', options)
    .order('moved_on', { ascending: false })
    .order('id');
  const salesQuery = supabase
    .from('feed_sale_history')
    .select('*', options)
    .order('sold_on', { ascending: false })
    .order('id');
  if (!record) {
    if (from) {
      movementQuery.gte('moved_on', from);
      salesQuery.gte('sold_on', from);
    }
    if (to) {
      movementQuery.lte('moved_on', to);
      salesQuery.lte('sold_on', to);
    }
    const contains = (v: string) =>
      '%' +
      v.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_') +
      '%';
    if (recipe) {
      movementQuery.ilike('formula_name', contains(recipe));
      salesQuery.ilike('formula_name', contains(recipe));
    }
    if (party) {
      movementQuery.ilike('shed_name', contains(party));
      salesQuery.ilike('customer_name', contains(party));
    }
  }
  if (record) {
    movementQuery.eq('id', record);
    salesQuery.eq('id', record);
  }

  return { movementQuery, salesQuery };
}
