begin;
select '1..1';

insert into auth.users (id, email) values
  ('d1000000-0000-4000-8000-000000000001', 'health-admin@example.test'),
  ('d1000000-0000-4000-8000-000000000002', 'health-reader@example.test'),
  ('d1000000-0000-4000-8000-000000000003', 'health-recipient@example.test'),
  ('d1000000-0000-4000-8000-000000000004', 'health-restricted@example.test');
insert into public.roles (code, name) values ('health_test_reader', 'Flock health reader');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'health_test_reader' and p.code in ('flocks.read','users.manage');
insert into public.user_roles (user_id, role_id)
select f.user_id, r.id from (values
  ('d1000000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('d1000000-0000-4000-8000-000000000002'::uuid, 'health_test_reader'),
  ('d1000000-0000-4000-8000-000000000003'::uuid, 'health_test_reader')
) f(user_id, code) join public.roles r on r.code = f.code;

insert into public.breeds (id,name) values ('d1000000-0000-4000-8000-000000000005', 'Health test breed');
insert into public.sheds (id,name) values
  ('d1000000-0000-4000-8000-000000000006', 'Health test shed'),
  ('d1000000-0000-4000-8000-000000000007', 'Unplaced health test shed');

set local role authenticated;
do $$
declare
  admin_id uuid := 'd1000000-0000-4000-8000-000000000001';
  reader_id uuid := 'd1000000-0000-4000-8000-000000000002';
  recipient_id uuid := 'd1000000-0000-4000-8000-000000000003';
  shed uuid := 'd1000000-0000-4000-8000-000000000006';
  batch uuid;
  stage_id uuid;
  staged_batch uuid;
  arrival_submission uuid := gen_random_uuid();
  placement jsonb := jsonb_build_array(jsonb_build_object('shedId', shed, 'birdCount', 100));
  vaccine uuid;
  dose uuid;
  booster uuid;
  vaccination uuid;
  submission uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id)::text, true);
  batch := public.register_flock('HEALTH-TEST', 'd1000000-0000-4000-8000-000000000005',
    '2026-11-27', 2, 'weeks', 100, jsonb_build_array(jsonb_build_object('shedId',shed,'birdCount',100)),
    gen_random_uuid(), gen_random_uuid());
  if exists (select id from public.flock_stages where flock_id = batch) then
    raise exception 'Arrival assigned an automatic stage';
  end if;
  staged_batch := public.register_flock(
    'HEALTH-TEST-INITIAL-STAGE', 'd1000000-0000-4000-8000-000000000005',
    '2026-11-27', 2, 'weeks', 100, placement, arrival_submission, gen_random_uuid(), 'Chicks'
  );
  if (select stage from public.flock_stages where flock_id = staged_batch) is distinct from 'Chicks' then
    raise exception 'Arrival stage is missing from flock history';
  end if;
  perform public.record_flock_stage(staged_batch, 'Growers', gen_random_uuid(), gen_random_uuid());
  if public.register_flock(
    'HEALTH-TEST-INITIAL-STAGE', 'd1000000-0000-4000-8000-000000000005',
    '2026-11-27', 2, 'weeks', 100, placement, arrival_submission, gen_random_uuid(), 'Chicks'
  ) is distinct from staged_batch
    or (select count(*) from public.flock_stages where flock_id = staged_batch) <> 2
    or (select stage from public.flock_stages where flock_id = staged_batch
        order by recorded_at desc, id desc limit 1) is distinct from 'Growers' then
    raise exception 'Retry changed the recorded stage';
  end if;
  begin
    perform public.register_flock(
      'HEALTH-TEST-INITIAL-STAGE', 'd1000000-0000-4000-8000-000000000005',
      '2026-11-27', 2, 'weeks', 100, placement, arrival_submission, gen_random_uuid()
    );
    raise exception 'Registration replay omitted the initial stage';
  exception when sqlstate 'P0409' then null;
  end;

  stage_id := public.record_flock_stage(batch, 'Growers', submission, gen_random_uuid());
  perform public.record_flock_stage(batch, 'Layers', gen_random_uuid(), gen_random_uuid());
  if public.record_flock_stage(batch, 'Growers', submission, gen_random_uuid()) <> stage_id
    or (select stage from public.flock_stages where flock_id = batch order by recorded_at desc, id desc limit 1) <> 'Layers'
  then
    raise exception 'Stage replay created a record or changed the current stage';
  end if;
  begin
    perform public.record_flock_stage(batch, 'Chicks', submission, gen_random_uuid());
    raise exception 'Changed stage replay was accepted';
  exception when sqlstate 'P0409' then null;
  end;

  vaccine := public.create_vaccine('Fixture vaccine', gen_random_uuid());
  dose := public.create_vaccine_schedule(vaccine, 'First dose', 21, gen_random_uuid());
  booster := public.create_vaccine_schedule(vaccine, 'Booster', 28, gen_random_uuid());
  if not exists (select 1 from public.get_flock_vaccine_schedule(batch, '2026-11-30')
    where id = dose and due_date = '2026-12-04' and not reminder_visible) then
    raise exception 'Expected a week-adjusted due date and no reminder without configuration';
  end if;
  perform public.set_vaccine_reminder(dose, array[recipient_id], gen_random_uuid(), 3);
  perform public.set_vaccine_reminder(dose, array[recipient_id], gen_random_uuid(), 3);

  perform set_config('request.jwt.claims', jsonb_build_object('sub', reader_id)::text, true);
  if exists (select 1 from public.get_flock_vaccine_schedule(batch, '2026-12-05') where reminder_visible)
    or exists (select * from public.vaccine_reminder_recipients) then
    raise exception 'Nonrecipient sees reminder or recipient assignments';
  end if;
  begin
    perform public.record_flock_stage(batch, 'Chicks', gen_random_uuid(), gen_random_uuid());
    raise exception 'Reader recorded a stage';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_vaccine_reminder(dose, array[reader_id], gen_random_uuid(), 0);
    raise exception 'Non-admin configured reminders';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.record_vaccination(vaccine, '2026-12-02', gen_random_uuid(), gen_random_uuid(), batch, shed, dose);
    raise exception 'Reader recorded a vaccination';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', recipient_id)::text, true);
  if not exists (select 1 from public.get_flock_vaccine_schedule(batch, '2026-12-01') where id = dose and reminder_visible)
    or exists (select 1 from public.get_flock_vaccine_schedule(batch, '2026-11-30') where reminder_visible)
  then
    raise exception 'Reminder starts at the wrong date or is missing for its recipient';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id)::text, true);
  perform public.record_vaccination(vaccine, '2026-12-01', gen_random_uuid(), gen_random_uuid(), p_shed_id => shed);
  begin
    perform public.record_vaccination(vaccine, '2026-12-01', gen_random_uuid(), gen_random_uuid(),
      batch, 'd1000000-0000-4000-8000-000000000007', dose);
    raise exception 'Unrelated shed accepted';
  exception when sqlstate 'P0404' then null;
  end;
  vaccination := public.record_vaccination(vaccine, '2026-12-02', submission, gen_random_uuid(), batch, shed, dose, 'Recorded on site');
  if public.record_vaccination(vaccine, '2026-12-02', submission, gen_random_uuid(), batch, shed, dose, 'Recorded on site') <> vaccination then
    raise exception 'Expected an unchanged replay to return the same vaccination';
  end if;
  begin
    perform public.record_vaccination(vaccine, '2026-12-02', gen_random_uuid(), gen_random_uuid(), batch, shed, dose);
    raise exception 'Scheduled dose recorded twice';
  exception when sqlstate 'P0409' then null;
  end;
  if (select count(*) from public.audit_events where target_id = stage_id::text and action = 'flock.stage.recorded') <> 1
    or (select count(*) from public.audit_events where target_id = vaccination::text and action = 'vaccination.recorded') <> 1
    or (select count(*) from public.audit_events where target_id = dose::text and action = 'vaccine.reminder.configured') <> 1
    or (select live_bird_count from public.flock_placements where flock_id = batch and shed_id = shed) <> 100 then
    raise exception 'Incorrect audit history or live bird count';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', recipient_id)::text, true);
  if not exists (select 1 from public.get_flock_vaccine_schedule(batch, '2026-12-05')
       where id = dose and not reminder_visible and vaccination_date = '2026-12-02')
    or not exists (select 1 from public.get_flock_vaccine_schedule(batch, '2026-12-05')
       where id = booster and vaccination_date is null) then
    raise exception 'Recorded vaccination failed to clear only its matching scheduled dose';
  end if;

  perform set_config('request.jwt.claims', '{"sub":"d1000000-0000-4000-8000-000000000004"}', true);
  if exists (select 1 from public.get_flock_vaccine_schedule(batch, '2026-12-05'))
    or exists (select id from public.vaccinations) or exists (select id from public.flock_stages) then
    raise exception 'Profile without flock read access sees flock health data';
  end if;
end;
$$;
select 'ok 1 - flock stages, age-based dose schedules, recipient reminders, vaccination and audit';
rollback;
