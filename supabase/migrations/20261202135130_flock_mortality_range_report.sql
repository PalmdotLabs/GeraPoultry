-- Allow read access to reporting fields only, under the same permissions as the report.
grant select (flock_id, shed_id, recorded_date, bird_count) on public.flock_mortality to authenticated;
create policy flock_mortality_report_read on public.flock_mortality for select to authenticated
using ((select public.has_permission('flocks.read')) and (select public.has_permission('farm.setup.read')));

create index flock_mortality_recorded_date_idx on public.flock_mortality (recorded_date);

create function public.get_flock_mortality_report(p_from date, p_to date, p_offset integer)
returns table (entries jsonb, row_count text, birds_lost text)
language sql stable security invoker set search_path = ''
as $$
  with daily as materialized (
    select m.recorded_date, m.flock_id, f.batch_code, m.shed_id, s.name as shed_name,
      sum(m.bird_count) as birds_lost
    from public.flock_mortality m
    join public.flocks f on f.id = m.flock_id
    join public.sheds s on s.id = m.shed_id
    where m.recorded_date between p_from and p_to
    group by m.recorded_date, m.flock_id, f.batch_code, m.shed_id, s.name
  ), page as (
    select d.recorded_date, d.flock_id, d.batch_code, d.shed_id, d.shed_name, d.birds_lost::text
    from daily d
    order by d.recorded_date desc, d.batch_code, d.shed_name, d.flock_id, d.shed_id
    limit 50 offset greatest(p_offset, 0)
  )
  select
    (select coalesce(jsonb_agg(to_jsonb(p) order by
      p.recorded_date desc, p.batch_code, p.shed_name, p.flock_id, p.shed_id), '[]'::jsonb) from page p),
    count(*)::text,
    coalesce(sum(d.birds_lost), 0)::text
  from daily d;
$$;

revoke all on function public.get_flock_mortality_report(date, date, integer) from public, anon, authenticated;
grant execute on function public.get_flock_mortality_report(date, date, integer) to authenticated;
