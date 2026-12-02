create function public.get_egg_production_report(
  p_from date, p_to date, p_offset integer
)
returns table (
  entries jsonb, row_count text,
  good_egg_count text, cracked_egg_count text, dirty_egg_count text, total_egg_count text
)
language sql stable security invoker set search_path = ''
as $$
  with daily as materialized (
    select c.collection_date, c.shed_id, s.name as shed_name, c.grade_id, g.name as grade_name,
      sum(c.good_egg_count) as good_egg_count,
      sum(c.cracked_egg_count) as cracked_egg_count,
      sum(c.dirty_egg_count) as dirty_egg_count,
      sum(c.total_egg_count) as total_egg_count
    from public.egg_collections c
    join public.sheds s on s.id = c.shed_id
    join public.egg_grades g on g.id = c.grade_id
    where c.collection_date between p_from and p_to
      and (select public.has_permission('eggs.collection.read'))
      and (select public.has_permission('farm.setup.read'))
    group by c.collection_date, c.shed_id, s.name, c.grade_id, g.name
  ), page as (
    select d.collection_date, d.shed_id, d.shed_name, d.grade_id, d.grade_name,
      d.good_egg_count::text, d.cracked_egg_count::text, d.dirty_egg_count::text, d.total_egg_count::text
    from daily d
    order by d.collection_date desc, d.shed_name, d.grade_name, d.shed_id, d.grade_id
    limit 50 offset greatest(p_offset, 0)
  )
  select
    (select coalesce(jsonb_agg(to_jsonb(p) order by
      p.collection_date desc, p.shed_name, p.grade_name, p.shed_id, p.grade_id), '[]'::jsonb) from page p),
    count(*)::text,
    coalesce(sum(d.good_egg_count), 0)::text,
    coalesce(sum(d.cracked_egg_count), 0)::text,
    coalesce(sum(d.dirty_egg_count), 0)::text,
    coalesce(sum(d.total_egg_count), 0)::text
  from daily d;
$$;

revoke all on function public.get_egg_production_report(date, date, integer) from public, anon, authenticated;
grant execute on function public.get_egg_production_report(date, date, integer) to authenticated;
