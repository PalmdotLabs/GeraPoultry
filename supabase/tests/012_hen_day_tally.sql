begin;
select '1..1';

insert into auth.users (id, email)
values
  ('c0000000-0000-4000-8000-000000000001', 'hen-admin@example.test'),
  ('c0000000-0000-4000-8000-000000000002', 'hen-flock-reader@example.test');
insert into public.roles (code, name) values ('hen_test_flock_reader', 'Hen-day flock reader');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'hen_test_flock_reader' and p.code = 'flocks.read';
insert into public.user_roles (user_id, role_id)
select fixture.user_id, r.id
from (values
  ('c0000000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('c0000000-0000-4000-8000-000000000002'::uuid, 'hen_test_flock_reader')
) fixture(user_id, role_code)
join public.roles r on r.code = fixture.role_code;

insert into public.breeds (id, name) values ('c0000000-0000-4000-8000-000000000003', 'Hen-day breed');
insert into public.sheds (id, name)
values ('c0000000-0000-4000-8000-000000000004', 'Hen-day North'),
       ('c0000000-0000-4000-8000-000000000005', 'Hen-day South');
insert into public.egg_grades (id, name)
values ('c0000000-0000-4000-8000-000000000006', 'Hen-day Grade A'),
       ('c0000000-0000-4000-8000-000000000007', 'Hen-day Grade B');

set local role authenticated;
do $$
declare
  north uuid := 'c0000000-0000-4000-8000-000000000004';
  south uuid := 'c0000000-0000-4000-8000-000000000005';
  grade_a uuid := 'c0000000-0000-4000-8000-000000000006';
  grade_b uuid := 'c0000000-0000-4000-8000-000000000007';
  flock uuid;
  tally record;
begin
  perform set_config('request.jwt.claims', '{"sub":"c0000000-0000-4000-8000-000000000001"}', true);
  flock := public.register_flock(
    'HEN-DAY-TEST', 'c0000000-0000-4000-8000-000000000003', date '2026-11-26', 0, 'days', 120,
    jsonb_build_array(jsonb_build_object('shedId', north, 'birdCount', 100),
      jsonb_build_object('shedId', south, 'birdCount', 20)), gen_random_uuid(), gen_random_uuid()
  );
  perform public.record_egg_collection('2026-11-27', north, 'Morning', grade_a, 30, 2, 3, gen_random_uuid(), gen_random_uuid(), flock);
  perform public.record_egg_collection('2026-11-27', north, 'Afternoon', grade_b, 30, 3, 2, gen_random_uuid(), gen_random_uuid(), flock);
  perform public.record_egg_collection('2026-11-27', north, 'Evening', grade_a, 90, 0, 0, gen_random_uuid(), gen_random_uuid());
  perform public.record_egg_collection('2026-11-27', south, 'Morning', grade_a, 20, 0, 0, gen_random_uuid(), gen_random_uuid(), flock);
  perform public.record_egg_collection('2026-11-26', north, 'Morning', grade_a, 0, 0, 0, gen_random_uuid(), gen_random_uuid(), flock);

  select * into strict tally from public.get_hen_day_tally(flock, north, '2026-11-27');
  if tally.eggs_laid is distinct from 70::bigint or tally.collection_count is distinct from 2::bigint then
    raise exception 'Expected all grades, shifts and qualities for exactly the flock/shed/date';
  end if;
  select * into strict tally from public.get_hen_day_tally(flock, north, '2026-11-26');
  if tally.eggs_laid is distinct from 0::bigint or tally.collection_count is distinct from 1::bigint then
    raise exception 'Expected a recorded zero count to be preserved';
  end if;
  select * into strict tally from public.get_hen_day_tally(flock, south, '2026-11-26');
  if tally.eggs_laid is not null or tally.collection_count is distinct from 0::bigint then
    raise exception 'Expected a missing collection to return a null total';
  end if;
  if exists (select 1 from public.get_hen_day_tally(flock, gen_random_uuid(), '2026-11-27')) then
    raise exception 'Expected no result for a shed unassigned to the flock';
  end if;

  perform set_config('request.jwt.claims', '{"sub":"c0000000-0000-4000-8000-000000000002"}', true);
  if exists (select 1 from public.get_hen_day_tally(flock, north, '2026-11-27')) then
    raise exception 'Expected flock read alone to disclose neither collections nor a report';
  end if;
end;
$$;
select 'ok 1 - hen-day grain, quality tally, zero versus missing and permissions';
rollback;
