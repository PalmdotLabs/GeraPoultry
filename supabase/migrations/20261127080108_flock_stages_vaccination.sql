insert into public.permissions (code, name, description) values
  ('flocks.stage.create', 'Record flock stage', 'Record manual stage changes for flock batches.'),
  ('flocks.vaccination.create', 'Record vaccination', 'Record vaccinations for a flock batch or shed.');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'admin' and r.is_system
  and p.code in ('flocks.stage.create', 'flocks.vaccination.create');

create table public.flock_stages (
  id uuid primary key default gen_random_uuid(),
  flock_id uuid not null references public.flocks (id),
  stage text not null check (char_length(stage) between 1 and 120),
  recorded_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references public.profiles (id),
  submission_id uuid not null,
  unique (created_by, submission_id)
);
create index flock_stages_history_idx on public.flock_stages (flock_id, recorded_at desc, id desc);

create table public.vaccines (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120 and name = btrim(name))
);
create unique index vaccines_name_unique on public.vaccines (lower(name));

create table public.vaccine_schedules (
  id uuid primary key default gen_random_uuid(),
  vaccine_id uuid not null references public.vaccines (id),
  dose_label text not null check (char_length(dose_label) between 1 and 120 and dose_label = btrim(dose_label)),
  age_days integer not null check (age_days >= 0),
  reminder_days integer check (reminder_days >= 0)
);
create unique index vaccine_schedules_dose_unique on public.vaccine_schedules (vaccine_id, lower(dose_label));

create table public.vaccine_reminder_recipients (
  schedule_id uuid not null references public.vaccine_schedules (id),
  profile_id uuid not null references public.profiles (id),
  primary key (schedule_id, profile_id)
);
create index vaccine_reminder_recipients_profile_idx on public.vaccine_reminder_recipients (profile_id);

create table public.vaccinations (
  id uuid primary key default gen_random_uuid(),
  flock_id uuid references public.flocks (id),
  shed_id uuid references public.sheds (id),
  vaccine_id uuid not null references public.vaccines (id),
  schedule_id uuid references public.vaccine_schedules (id),
  vaccination_date date not null check (vaccination_date between date '0001-01-01' and date '9999-12-31'),
  remarks text check (char_length(remarks) <= 500),
  created_by uuid not null references public.profiles (id),
  submission_id uuid not null,
  check (flock_id is not null or shed_id is not null),
  check (schedule_id is null or flock_id is not null),
  foreign key (flock_id, shed_id) references public.flock_placements (flock_id, shed_id),
  unique (created_by, submission_id),
  unique (flock_id, schedule_id)
);
create index vaccinations_history_idx on public.vaccinations (flock_id, vaccination_date desc, id);
create index vaccinations_shed_idx on public.vaccinations (shed_id);
create index vaccinations_vaccine_idx on public.vaccinations (vaccine_id);
create index vaccinations_schedule_idx on public.vaccinations (schedule_id);

alter table public.flock_stages enable row level security;
alter table public.vaccines enable row level security;
alter table public.vaccine_schedules enable row level security;
alter table public.vaccine_reminder_recipients enable row level security;
alter table public.vaccinations enable row level security;

revoke all on public.flock_stages, public.vaccines, public.vaccine_schedules,
  public.vaccine_reminder_recipients, public.vaccinations from public, anon, authenticated;
grant select (id, flock_id, stage, recorded_at) on public.flock_stages to authenticated;
grant select on public.vaccines, public.vaccine_schedules, public.vaccine_reminder_recipients to authenticated;
grant select (id, flock_id, shed_id, vaccine_id, schedule_id, vaccination_date, remarks)
  on public.vaccinations to authenticated;

create policy flock_stages_read on public.flock_stages for select to authenticated
using ((select public.has_permission('flocks.read')));
create policy vaccines_read on public.vaccines for select to authenticated
using ((select public.has_permission('flocks.read')));
create policy vaccine_schedules_read on public.vaccine_schedules for select to authenticated
using ((select public.has_permission('flocks.read')));
create policy vaccine_recipients_read on public.vaccine_reminder_recipients for select to authenticated
using (
  (select public.has_permission('flocks.read'))
  and (profile_id = (select auth.uid()) or (select public.is_active_authoritative_admin(auth.uid(), true)))
);
create policy vaccinations_read on public.vaccinations for select to authenticated
using ((select public.has_permission('flocks.read')));

create function farm_private.record_flock_stage(
  p_flock_id uuid, p_stage text, p_submission_id uuid, p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  label text := btrim(p_stage);
  entry public.flock_stages;
  entry_id uuid;
begin
  if actor is null or not public.has_permission('flocks.stage.create') then
    raise exception using errcode = '42501', message = 'Flock stage permission is required.';
  end if;
  if label is null or char_length(label) not between 1 and 120 or label ~ '^[[:space:]]|[[:space:]]$'
    or p_flock_id is null or p_submission_id is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter a flock stage.';
  end if;
  perform 1 from public.flocks f where f.id = p_flock_id for no key update;
  if not found then
    raise exception using errcode = 'P0404', message = 'Flock not found.';
  end if;

  insert into public.flock_stages (flock_id, stage, created_by, submission_id)
  values (p_flock_id, label, actor, p_submission_id)
  on conflict (created_by, submission_id) do nothing returning id into entry_id;

  if entry_id is null then
    select * into strict entry from public.flock_stages
    where created_by = actor and submission_id = p_submission_id;
    if row(entry.flock_id, entry.stage) is distinct from row(p_flock_id, label) then
      raise exception using errcode = 'P0409', message = 'Submission already exists with a different stage.';
    end if;
    return entry.id;
  end if;

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'flock.stage.recorded', 'flock_stage', entry_id::text, p_request_id,
    jsonb_build_object('flockId', p_flock_id, 'stage', label));
  return entry_id;
end;
$$;

create function farm_private.require_vaccine_admin()
returns void language plpgsql security invoker set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and public.is_active_authoritative_admin(p.id, p.is_active)
  ) then
    raise exception using errcode = '42501', message = 'System administrator access is required.';
  end if;
end;
$$;
revoke all on function farm_private.require_vaccine_admin() from public, anon, authenticated;

create function farm_private.create_vaccine(p_name text, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  label text := btrim(p_name);
  entry_id uuid;
begin
  perform farm_private.require_vaccine_admin();
  if label is null or char_length(label) not between 1 and 120 or label ~ '^[[:space:]]|[[:space:]]$'
    or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter a vaccine name.';
  end if;
  insert into public.vaccines (name) values (label)
  on conflict (lower(name)) do nothing returning id into entry_id;
  if entry_id is null then
    return (select id from public.vaccines where lower(name) = lower(label));
  end if;
  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (auth.uid(), 'vaccine.created', 'vaccine', entry_id::text, p_request_id, jsonb_build_object('name', label));
  return entry_id;
end;
$$;

create function farm_private.create_vaccine_schedule(
  p_vaccine_id uuid, p_dose_label text, p_age_days integer, p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  label text := btrim(p_dose_label);
  entry public.vaccine_schedules;
  entry_id uuid;
begin
  perform farm_private.require_vaccine_admin();
  if label is null or char_length(label) not between 1 and 120 or label ~ '^[[:space:]]|[[:space:]]$'
    or p_age_days is null or p_age_days < 0 or p_vaccine_id is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter a dose label and a nonnegative age in days.';
  end if;
  insert into public.vaccine_schedules (vaccine_id, dose_label, age_days)
  values (p_vaccine_id, label, p_age_days)
  on conflict (vaccine_id, lower(dose_label)) do nothing returning id into entry_id;
  if entry_id is null then
    select * into strict entry from public.vaccine_schedules s
    where s.vaccine_id = p_vaccine_id and lower(s.dose_label) = lower(label);
    if entry.age_days <> p_age_days then
      raise exception using errcode = 'P0409', message = 'This dose label already has a different age.';
    end if;
    return entry.id;
  end if;
  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (auth.uid(), 'vaccine.schedule.created', 'vaccine_schedule', entry_id::text, p_request_id,
    jsonb_build_object('vaccineId', p_vaccine_id, 'doseLabel', label, 'ageDays', p_age_days));
  return entry_id;
exception when foreign_key_violation then
  raise exception using errcode = 'P0404', message = 'Vaccine not found.';
end;
$$;

create function farm_private.set_vaccine_reminder(
  p_schedule_id uuid, p_recipient_ids uuid[], p_request_id uuid, p_reminder_days integer default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  old_days integer;
  old_recipients uuid[];
  recipients uuid[];
begin
  perform farm_private.require_vaccine_admin();
  if p_schedule_id is null or p_reminder_days < 0 or p_recipient_ids is null or p_request_id is null
    or (p_reminder_days is null) <> (cardinality(p_recipient_ids) = 0) then
    raise exception using errcode = '22023', message = 'Set both reminder timing and recipients, or clear both to turn off reminders.';
  end if;
  select s.reminder_days into old_days from public.vaccine_schedules s
  where s.id = p_schedule_id for no key update;
  if not found then
    raise exception using errcode = 'P0404', message = 'Vaccine schedule not found.';
  end if;
  select array(select distinct id from unnest(p_recipient_ids) as r(id) order by id) into recipients;
  select array(select r.profile_id from public.vaccine_reminder_recipients r
    where r.schedule_id = p_schedule_id order by r.profile_id) into old_recipients;
  if old_days is not distinct from p_reminder_days and old_recipients = recipients then
    return p_schedule_id;
  end if;
  if exists (
    select 1 from unnest(recipients) as r(id)
    where not exists (select 1 from public.profiles p where p.id = r.id and p.is_active)
  ) then
    raise exception using errcode = '22023', message = 'Select active reminder recipients.';
  end if;

  update public.vaccine_schedules set reminder_days = p_reminder_days where id = p_schedule_id;
  delete from public.vaccine_reminder_recipients where schedule_id = p_schedule_id;
  insert into public.vaccine_reminder_recipients (schedule_id, profile_id)
  select p_schedule_id, id from unnest(recipients) as r(id);

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (auth.uid(), 'vaccine.reminder.configured', 'vaccine_schedule', p_schedule_id::text, p_request_id,
    jsonb_build_object('previousDays', old_days, 'previousRecipients', old_recipients,
      'reminderDays', p_reminder_days, 'recipientIds', recipients));
  return p_schedule_id;
end;
$$;

create function farm_private.record_vaccination(
  p_vaccine_id uuid, p_vaccination_date date, p_submission_id uuid, p_request_id uuid,
  p_flock_id uuid default null, p_shed_id uuid default null, p_schedule_id uuid default null, p_remarks text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  notes text := nullif(btrim(p_remarks), '');
  entry public.vaccinations;
  entry_id uuid;
begin
  if actor is null or not public.has_permission('flocks.vaccination.create') then
    raise exception using errcode = '42501', message = 'Vaccination recording permission is required.';
  end if;
  if (p_flock_id is null and p_shed_id is null) or p_vaccine_id is null
    or p_vaccination_date is null or p_vaccination_date not between date '0001-01-01' and date '9999-12-31'
    or char_length(notes) > 500 or p_submission_id is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter vaccination details.';
  end if;
  if p_schedule_id is not null and (p_flock_id is null or not exists (
    select 1 from public.vaccine_schedules s where s.id = p_schedule_id and s.vaccine_id = p_vaccine_id
  )) then
    raise exception using errcode = '22023', message = 'Select a flock and a dose for the selected vaccine.';
  end if;

  insert into public.vaccinations
    (flock_id, shed_id, vaccine_id, schedule_id, vaccination_date, remarks, created_by, submission_id)
  values (p_flock_id, p_shed_id, p_vaccine_id, p_schedule_id, p_vaccination_date, notes, actor, p_submission_id)
  on conflict (created_by, submission_id) do nothing returning id into entry_id;

  if entry_id is null then
    select * into strict entry from public.vaccinations
    where created_by = actor and submission_id = p_submission_id;
    if row(entry.flock_id, entry.shed_id, entry.vaccine_id, entry.schedule_id, entry.vaccination_date, entry.remarks)
      is distinct from row(p_flock_id, p_shed_id, p_vaccine_id, p_schedule_id, p_vaccination_date, notes) then
      raise exception using errcode = 'P0409', message = 'Submission already exists with different vaccination details.';
    end if;
    return entry.id;
  end if;

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'vaccination.recorded', 'vaccination', entry_id::text, p_request_id,
    jsonb_build_object('flockId', p_flock_id, 'shedId', p_shed_id, 'vaccineId', p_vaccine_id,
      'scheduleId', p_schedule_id, 'vaccinationDate', p_vaccination_date));
  return entry_id;
exception when foreign_key_violation then
  raise exception using errcode = 'P0404', message = 'Vaccine, flock or shed placement not found.';
when unique_violation then
  raise exception using errcode = 'P0409', message = 'This scheduled dose has already been recorded for the flock.';
end;
$$;

create function public.get_flock_vaccine_schedule(p_flock_id uuid, p_as_of date)
returns table (
  id uuid, vaccine_id uuid, vaccine_name text, dose_label text,
  due_date date, vaccination_date date, reminder_visible boolean
)
language sql stable security invoker set search_path = ''
as $$
  select s.id, v.id, v.name, s.dose_label,
    case when d.days_until_due between (date '0001-01-01' - f.arrival_date)
      and (date '9999-12-31' - f.arrival_date)
      then f.arrival_date + d.days_until_due::integer end,
    a.vaccination_date,
    a.id is null and s.reminder_days is not null
      and (f.arrival_date - p_as_of)::bigint + d.days_until_due <= s.reminder_days
      and exists (select 1 from public.vaccine_reminder_recipients r
        where r.schedule_id = s.id and r.profile_id = (select auth.uid()))
  from public.flocks f
  cross join public.vaccine_schedules s
  cross join lateral (
    select s.age_days::bigint - f.age_at_arrival::bigint * case f.age_unit when 'weeks' then 7 else 1 end
      as days_until_due
  ) d
  join public.vaccines v on v.id = s.vaccine_id
  left join public.vaccinations a on a.flock_id = f.id and a.schedule_id = s.id
  where f.id = p_flock_id
    and p_as_of between date '0001-01-01' and date '9999-12-31'
  order by d.days_until_due, v.name, s.dose_label;
$$;
revoke all on function public.get_flock_vaccine_schedule(uuid, date) from public, anon, authenticated;
grant execute on function public.get_flock_vaccine_schedule(uuid, date) to authenticated;

create function public.record_flock_stage(
  p_flock_id uuid, p_stage text, p_submission_id uuid, p_request_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_flock_stage(p_flock_id, p_stage, p_submission_id, p_request_id);

revoke all on function farm_private.record_flock_stage(uuid, text, uuid, uuid),
  public.record_flock_stage(uuid, text, uuid, uuid)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.record_flock_stage(uuid, text, uuid, uuid),
  public.record_flock_stage(uuid, text, uuid, uuid) to authenticated;

create function public.create_vaccine(
  p_name text, p_request_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.create_vaccine(p_name, p_request_id);

revoke all on function farm_private.create_vaccine(text, uuid),
  public.create_vaccine(text, uuid)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.create_vaccine(text, uuid),
  public.create_vaccine(text, uuid) to authenticated;

create function public.create_vaccine_schedule(
  p_vaccine_id uuid, p_dose_label text, p_age_days integer, p_request_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.create_vaccine_schedule(p_vaccine_id, p_dose_label, p_age_days, p_request_id);

revoke all on function farm_private.create_vaccine_schedule(uuid, text, integer, uuid),
  public.create_vaccine_schedule(uuid, text, integer, uuid)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.create_vaccine_schedule(uuid, text, integer, uuid),
  public.create_vaccine_schedule(uuid, text, integer, uuid) to authenticated;

create function public.set_vaccine_reminder(
  p_schedule_id uuid, p_recipient_ids uuid[], p_request_id uuid, p_reminder_days integer default null
)
returns uuid language sql security invoker set search_path = ''
return farm_private.set_vaccine_reminder(p_schedule_id, p_recipient_ids, p_request_id, p_reminder_days);

revoke all on function farm_private.set_vaccine_reminder(uuid, uuid[], uuid, integer),
  public.set_vaccine_reminder(uuid, uuid[], uuid, integer)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.set_vaccine_reminder(uuid, uuid[], uuid, integer),
  public.set_vaccine_reminder(uuid, uuid[], uuid, integer) to authenticated;

create function public.record_vaccination(
  p_vaccine_id uuid, p_vaccination_date date, p_submission_id uuid, p_request_id uuid,
  p_flock_id uuid default null, p_shed_id uuid default null, p_schedule_id uuid default null, p_remarks text default null
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_vaccination(p_vaccine_id, p_vaccination_date, p_submission_id, p_request_id,
  p_flock_id, p_shed_id, p_schedule_id, p_remarks);

revoke all on function farm_private.record_vaccination(uuid, date, uuid, uuid, uuid, uuid, uuid, text),
  public.record_vaccination(uuid, date, uuid, uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.record_vaccination(uuid, date, uuid, uuid, uuid, uuid, uuid, text),
  public.record_vaccination(uuid, date, uuid, uuid, uuid, uuid, uuid, text) to authenticated;
