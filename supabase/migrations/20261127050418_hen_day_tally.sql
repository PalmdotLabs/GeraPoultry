create function public.get_hen_day_tally(
  p_flock_id uuid,
  p_shed_id uuid,
  p_collection_date date
)
returns table (eggs_laid bigint, collection_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select sum(e.total_egg_count)::bigint, count(e.id)
  from public.flock_placements p
  left join public.egg_collections e
    on e.flock_id = p.flock_id
    and e.shed_id = p.shed_id
    and e.collection_date = p_collection_date
  where p.flock_id = p_flock_id
    and p.shed_id = p_shed_id
    and (select public.has_permission('flocks.read'))
    and (select public.has_permission('eggs.collection.read'))
  group by p.flock_id, p.shed_id;
$$;

revoke all on function public.get_hen_day_tally(uuid, uuid, date)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function public.get_hen_day_tally(uuid, uuid, date) to authenticated;
