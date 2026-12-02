begin;
select '1..1';

insert into auth.users (id, email) values
  ('d8100000-0000-4000-8000-000000000001', 'mortality-report-admin@example.test'),
  ('d8100000-0000-4000-8000-000000000002', 'mortality-report-limited@example.test');
insert into public.roles (code, name) values ('mortality_report_limited_reader', 'Flock read only');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'mortality_report_limited_reader' and p.code = 'flocks.read';
insert into public.user_roles (user_id, role_id)
select f.user_id, r.id from (values
  ('d8100000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('d8100000-0000-4000-8000-000000000002'::uuid, 'mortality_report_limited_reader')
) f(user_id, code) join public.roles r on r.code = f.code;
insert into public.breeds (id,name) values ('d8100000-0000-4000-8000-000000000003', 'Mortality report breed');
insert into public.sheds (id,name) values
  ('d8100000-0000-4000-8000-000000000004', 'Mortality report shed A'),
  ('d8100000-0000-4000-8000-000000000005', 'Mortality report shed B');

set local role authenticated;
do $$
declare
  flock uuid;
  shed_a uuid := 'd8100000-0000-4000-8000-000000000004';
  shed_b uuid := 'd8100000-0000-4000-8000-000000000005';
  report record;
begin
  perform set_config('request.jwt.claims','{"sub":"d8100000-0000-4000-8000-000000000001"}',true);
  flock := public.register_flock(
    'MORTALITY-REPORT-TEST','d8100000-0000-4000-8000-000000000003','2026-11-29',0,'days',100,
    jsonb_build_array(jsonb_build_object('shedId',shed_a,'birdCount',40),
      jsonb_build_object('shedId',shed_b,'birdCount',60)),
    gen_random_uuid(),gen_random_uuid());
  perform public.record_flock_mortality(flock,shed_a,'2026-11-30',1,'private remark',gen_random_uuid(),gen_random_uuid());
  perform public.record_flock_mortality(flock,shed_a,'2026-11-30',2,null,gen_random_uuid(),gen_random_uuid());
  perform public.record_flock_mortality(flock,shed_b,'2026-12-01',4,null,gen_random_uuid(),gen_random_uuid());
  perform public.record_flock_mortality(flock,shed_b,'2026-12-02',5,null,gen_random_uuid(),gen_random_uuid());

  select * into strict report from public.get_flock_mortality_report('2026-11-30','2026-12-01',0);
  if (report.row_count,report.birds_lost) is distinct from ('2','7')
      or report.entries->0->>'shed_id' is distinct from shed_b::text
      or report.entries->1->>'flock_id' is distinct from flock::text
      or report.entries->1->>'birds_lost' is distinct from '3'
      or (select sum(bird_count)::text from public.flock_mortality
          where recorded_date between '2026-11-30' and '2026-12-01') is distinct from '7' then
    raise exception 'Mortality did not reconcile to source counts by date, flock and shed: %', report;
  end if;
  if (select sum(live_bird_count) from public.flock_placements where flock_id = flock) <> 88 then
    raise exception 'Expected current counts to include later losses';
  end if;

  select * into strict report from public.get_flock_mortality_report('2026-11-30','2026-12-01',50);
  if report.entries is distinct from '[]'::jsonb or report.birds_lost is distinct from '7' then
    raise exception 'The report total depended on page offset';
  end if;
  begin
    perform remarks from public.flock_mortality;
    raise exception 'Report access should exclude private remarks';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims','{"sub":"d8100000-0000-4000-8000-000000000002"}',true);
  select * into strict report from public.get_flock_mortality_report('2026-11-30','2026-12-01',0);
  if report.row_count is distinct from '0' or report.birds_lost is distinct from '0' or
      exists(select bird_count from public.flock_mortality) then
    raise exception 'The report exposed mortality without farm setup read permission';
  end if;
end;
$$;

set local role anon;
do $$
begin
  perform public.get_flock_mortality_report('2026-11-30','2026-12-01',0);
  raise exception 'Anonymous execution should be forbidden';
exception when insufficient_privilege then null;
end;
$$;
select 'ok 1 - mortality report reconciles recorded losses by period, batch and shed';
rollback;
