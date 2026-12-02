begin;
select '1..1';

insert into auth.users (id, email) values
  ('d8000000-0000-4000-8000-000000000001', 'egg-production-admin@example.test'),
  ('d8000000-0000-4000-8000-000000000002', 'egg-production-limited@example.test');
insert into public.roles (code, name) values ('egg_production_limited_reader', 'Collection read only');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'egg_production_limited_reader' and p.code = 'eggs.collection.read';
insert into public.user_roles (user_id, role_id)
select f.user_id, r.id from (values
  ('d8000000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('d8000000-0000-4000-8000-000000000002'::uuid, 'egg_production_limited_reader')
) f(user_id, code) join public.roles r on r.code = f.code;
insert into public.sheds (id,name) values ('d8000000-0000-4000-8000-000000000003', 'Egg production test shed');
insert into public.egg_grades (id,name) values ('d8000000-0000-4000-8000-000000000004', 'Egg production test grade');

set local role authenticated;
do $$
declare
  shed uuid := 'd8000000-0000-4000-8000-000000000003';
  grade uuid := 'd8000000-0000-4000-8000-000000000004';
  report record;
begin
  perform set_config('request.jwt.claims','{"sub":"d8000000-0000-4000-8000-000000000001"}',true);
  perform public.record_egg_collection('2030-01-31',shed,'AM',grade,5,1,2,gen_random_uuid(),gen_random_uuid(),null);
  perform public.record_egg_collection('2030-01-31',shed,'PM',grade,3,2,1,gen_random_uuid(),gen_random_uuid(),null);
  perform public.record_egg_collection('2030-02-01',shed,'AM',grade,4,0,1,gen_random_uuid(),gen_random_uuid(),null);
  perform public.record_egg_collection('2030-02-02',shed,'AM',grade,10,0,0,gen_random_uuid(),gen_random_uuid(),null);

  select * into strict report from public.get_egg_production_report('2030-01-31','2030-02-01',0);
  if (report.row_count, report.good_egg_count, report.cracked_egg_count, report.dirty_egg_count, report.total_egg_count)
      is distinct from ('2','12','3','4','19')
      or report.entries->0->>'collection_date' is distinct from '2030-02-01'
      or report.entries->1->>'total_egg_count' is distinct from '14' then
    raise exception 'Range boundaries, quality totals or daily ordering are incorrect: %', report;
  end if;

  select * into strict report from public.get_egg_production_report('2030-01-31','2030-02-01',50);
  if report.entries is distinct from '[]'::jsonb or report.row_count is distinct from '2'
      or report.total_egg_count is distinct from '19' then
    raise exception 'An out-of-range page changed period totals';
  end if;

  select * into strict report from public.get_egg_production_report('2029-01-01','2029-01-02',0);
  if report.entries is distinct from '[]'::jsonb or report.row_count is distinct from '0'
      or report.total_egg_count is distinct from '0' then
    raise exception 'Empty period returned production';
  end if;

  perform set_config('request.jwt.claims','{"sub":"d8000000-0000-4000-8000-000000000002"}',true);
  select * into strict report from public.get_egg_production_report('2030-01-31','2030-02-01',0);
  if report.entries is distinct from '[]'::jsonb or report.total_egg_count is distinct from '0' then
    raise exception 'Report exposed records without farm setup read permission';
  end if;
end;
$$;

reset role;
update public.egg_collections set good_egg_count = 8
where collection_date = '2030-01-31' and shift = 'AM'
  and shed_id = 'd8000000-0000-4000-8000-000000000003';

set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claims','{"sub":"d8000000-0000-4000-8000-000000000001"}',true);
  if (select total_egg_count from public.get_egg_production_report('2030-01-31','2030-02-01',0)) is distinct from '22' then
    raise exception 'The report did not reflect changes to its source rows';
  end if;
end;
$$;

set local role anon;
do $$
begin
  perform public.get_egg_production_report('2030-01-31','2030-02-01',0);
  raise exception 'Anonymous execution should be forbidden';
exception when insufficient_privilege then null;
end;
$$;
select 'ok 1 - egg production range reconciles source counts, dates, pages and permissions';
rollback;
