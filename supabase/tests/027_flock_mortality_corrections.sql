begin;
select '1..1';

insert into auth.users (id, email) values
  ('da100000-0000-4000-8000-000000000001', 'mortality-correction-admin@example.test'),
  ('da100000-0000-4000-8000-000000000002', 'mortality-correction-employee@example.test');

insert into public.roles (code, name) values ('mortality_correction_employee', 'Mortality entry employee');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'mortality_correction_employee'
  and p.code in ('flocks.read', 'flocks.mortality.create', 'farm.setup.read', 'admin.access');
insert into public.user_roles (user_id, role_id)
select u.id, r.id from (values
  ('da100000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('da100000-0000-4000-8000-000000000002'::uuid, 'mortality_correction_employee')
) u(id, code) join public.roles r on r.code = u.code;

insert into public.breeds (id, name)
values ('da100000-0000-4000-8000-000000000003', 'Correction test breed');
insert into public.sheds (id, name) values
  ('da100000-0000-4000-8000-000000000004', 'Correction source shed'),
  ('da100000-0000-4000-8000-000000000005', 'Correction destination shed');

set local role authenticated;
do $$
declare
  source_shed uuid := 'da100000-0000-4000-8000-000000000004';
  destination_shed uuid := 'da100000-0000-4000-8000-000000000005';
  flock uuid;
  mortality uuid;
  original_submission uuid := gen_random_uuid();
  correction_submission uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claims', '{"sub":"da100000-0000-4000-8000-000000000001"}', true);
  flock := public.register_flock(
    'MORTALITY-CORRECTION-TEST','da100000-0000-4000-8000-000000000003','2026-11-29',0,'days',10,
    jsonb_build_array(jsonb_build_object('shedId',source_shed,'birdCount',10)), gen_random_uuid(),gen_random_uuid());
  mortality := public.record_flock_mortality(flock,source_shed,'2026-11-30',4,'Original remarks',original_submission,gen_random_uuid());
  perform public.record_flock_movement(flock,source_shed,destination_shed,'2026-12-01',3,gen_random_uuid(),gen_random_uuid());

  perform set_config('request.jwt.claims', '{"sub":"da100000-0000-4000-8000-000000000002"}', true);
  begin
    perform public.correct_flock_mortality(flock,mortality,0,2,'Duplicate count',correction_submission,gen_random_uuid());
    raise exception 'Employee corrected mortality';
  exception when insufficient_privilege then null;
  end;
  begin
    perform farm_private.correct_flock_mortality(flock,mortality,0,2,'Duplicate count',correction_submission,gen_random_uuid());
    raise exception 'Employee bypassed the public wrapper';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', '{"sub":"da100000-0000-4000-8000-000000000001"}', true);
  begin
    perform public.correct_flock_mortality(gen_random_uuid(),mortality,0,2,'Wrong flock',gen_random_uuid(),gen_random_uuid());
    raise exception 'Correction crossed flock boundaries';
  exception when sqlstate 'P0404' then null;
  end;
  begin
    perform public.correct_flock_mortality(flock,mortality,0,8,'Too many birds',gen_random_uuid(),gen_random_uuid());
    raise exception 'Correction overdrew the source shed';
  exception when sqlstate 'P0409' then null;
  end;
  if (select live_bird_count from public.flock_placements where flock_id=flock and shed_id=source_shed) <> 3
    or not exists (select 1 from public.flock_mortality where id=mortality and correction_version=0 and corrected_bird_count is null)
  then raise exception 'Rejected correction changed the flock'; end if;

  if public.correct_flock_mortality(flock,mortality,0,2,' Duplicate count ',correction_submission,gen_random_uuid()) <> mortality
    or public.correct_flock_mortality(flock,mortality,0,2,'Duplicate count',correction_submission,gen_random_uuid()) <> mortality
  then raise exception 'Correction or replay returned a different record'; end if;

  if public.record_flock_mortality(flock,source_shed,'2026-11-30',4,'Original remarks',original_submission,gen_random_uuid()) <> mortality
  then raise exception 'Original mortality retry no longer works'; end if;

  begin
    perform public.correct_flock_mortality(flock,mortality,0,3,'Stale count',gen_random_uuid(),gen_random_uuid());
    raise exception 'Stale count overwrote a newer correction';
  exception when sqlstate 'P0409' then null;
  end;
  begin
    perform public.correct_flock_mortality(flock,mortality,0,3,'Changed retry',correction_submission,gen_random_uuid());
    raise exception 'Changed correction retry overwrote the original correction';
  exception when sqlstate 'P0409' then null;
  end;

  if (select live_bird_count from public.flock_placements where flock_id=flock and shed_id=source_shed) <> 5
    or (select live_bird_count from public.flock_placements where flock_id=flock and shed_id=destination_shed) <> 3
    or (select birds_lost from public.get_flock_mortality_report('2026-11-30','2026-11-30',0)) <> '2'
    or not exists (select 1 from public.flock_mortality where id=mortality and bird_count=4 and corrected_bird_count=2 and correction_version=1)
    or (select count(*) from public.audit_events where target_id=mortality::text and action='flock.mortality.corrected') <> 1
    or not exists (select 1 from public.audit_events where target_id=mortality::text and action='flock.mortality.corrected'
        and actor_id=auth.uid() and metadata->>'previousBirdCount'='4'
        and metadata->>'birdCount'='2' and metadata->>'reason'='Duplicate count')
  then raise exception 'Corrected count, live placements, report or audit trail did not reconcile'; end if;

  perform public.correct_flock_mortality(flock,mortality,1,3,'Recount confirmed',gen_random_uuid(),gen_random_uuid());
  if (select live_bird_count from public.flock_placements where flock_id=flock and shed_id=source_shed) <> 4
    or (select birds_lost from public.get_flock_mortality_report('2026-11-30','2026-11-30',0)) <> '3'
    or not exists (select 1 from public.flock_mortality where id=mortality and bird_count=4 and corrected_bird_count=3 and correction_version=2)
  then raise exception 'Second correction did not use the prior effective count'; end if;
end;
$$;
select 'ok 1 - authorized mortality count corrections, atomic deltas, original and correction replays, stale writes, reports and audit';
rollback;
