insert into public.permissions (code, name, description)
values ('flocks.movement.create', 'Move flock birds', 'Transfer live birds between sheds within a flock.');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'admin' and r.is_system and p.code = 'flocks.movement.create';

-- Keep original placements intact. Sheds first reached by transfer have zero initial birds.
alter table public.flock_placements
  drop constraint flock_placements_bird_count_check,
  drop constraint flock_placements_live_bird_count_valid,
  add constraint flock_placements_initial_count_valid check (bird_count >= 0),
  add constraint flock_placements_live_bird_count_valid check (live_bird_count >= 0);

create table public.flock_movements (
  id uuid primary key default gen_random_uuid(),
  flock_id uuid not null references public.flocks (id),
  source_shed_id uuid not null references public.sheds (id),
  destination_shed_id uuid not null references public.sheds (id),
  movement_date date not null check (movement_date between date '0001-01-01' and date '9999-12-31'),
  bird_count integer not null check (bird_count > 0),
  created_by uuid not null references public.profiles (id),
  submission_id uuid not null,
  check (source_shed_id <> destination_shed_id),
  unique (created_by, submission_id)
);

create index flock_movements_flock_date_idx on public.flock_movements (flock_id, movement_date desc, id);
create index flock_movements_source_idx on public.flock_movements (source_shed_id);
create index flock_movements_destination_idx on public.flock_movements (destination_shed_id);
alter table public.flock_movements enable row level security;
revoke all on public.flock_movements from public, anon, authenticated;
grant select (id, flock_id, source_shed_id, destination_shed_id, movement_date, bird_count)
  on public.flock_movements to authenticated;
create policy flock_movements_read on public.flock_movements for select to authenticated
using ((select public.has_permission('flocks.read')));

create function farm_private.record_flock_movement(
  p_flock_id uuid, p_source_shed_id uuid, p_destination_shed_id uuid,
  p_movement_date date, p_bird_count integer, p_submission_id uuid, p_request_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  movement_id uuid;
  previous_entry public.flock_movements%rowtype;
begin
  if actor_id is null or not public.has_permission('flocks.movement.create') then
    raise exception using errcode = '42501', message = 'Flock movement permission is required.';
  end if;

  if p_flock_id is null or p_source_shed_id is null or p_destination_shed_id is null
    or p_source_shed_id = p_destination_shed_id
    or p_movement_date is null or p_movement_date not between date '0001-01-01' and date '9999-12-31'
    or p_bird_count is null or p_bird_count <= 0 or p_submission_id is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Invalid flock movement.';
  end if;

  insert into public.flock_movements
    (flock_id, source_shed_id, destination_shed_id, movement_date, bird_count, created_by, submission_id)
  values (p_flock_id, p_source_shed_id, p_destination_shed_id, p_movement_date, p_bird_count, actor_id, p_submission_id)
  on conflict (created_by, submission_id) do nothing
  returning id into movement_id;

  if movement_id is null then
    select * into strict previous_entry from public.flock_movements m
    where m.created_by = actor_id and m.submission_id = p_submission_id;
    if row(previous_entry.flock_id, previous_entry.source_shed_id, previous_entry.destination_shed_id,
        previous_entry.movement_date, previous_entry.bird_count)
      is distinct from row(p_flock_id, p_source_shed_id, p_destination_shed_id, p_movement_date, p_bird_count) then
      raise exception using errcode = 'P0409', message = 'Submission already exists with different movement details.';
    end if;
    return previous_entry.id;
  end if;

  -- Serialize movements within the flock without conflicting with the ledger FK's key-share lock.
  perform 1 from public.flocks where id = p_flock_id for no key update;

  update public.flock_placements p
  set live_bird_count = p.live_bird_count - p_bird_count
  where p.flock_id = p_flock_id and p.shed_id = p_source_shed_id and p.live_bird_count >= p_bird_count;
  if not found then
    if not exists (select 1 from public.flock_placements p where p.flock_id = p_flock_id and p.shed_id = p_source_shed_id) then
      raise exception using errcode = 'P0404', message = 'Source placement not found.';
    end if;
    raise exception using errcode = 'P0410', message = 'Movement exceeds the live bird count in the source shed.';
  end if;

  insert into public.flock_placements (flock_id, shed_id, bird_count)
  values (p_flock_id, p_destination_shed_id, 0)
  on conflict (flock_id, shed_id) do nothing;

  update public.flock_placements p
  set live_bird_count = p.live_bird_count + p_bird_count
  where p.flock_id = p_flock_id and p.shed_id = p_destination_shed_id;

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor_id, 'flock.movement.recorded', 'flock_movement', movement_id::text, p_request_id,
    jsonb_build_object('flockId', p_flock_id, 'sourceShedId', p_source_shed_id,
      'destinationShedId', p_destination_shed_id, 'movementDate', p_movement_date, 'birdCount', p_bird_count));
  return movement_id;
exception when foreign_key_violation then
  raise exception using errcode = 'P0404', message = 'Flock or shed not found.';
end;
$$;

create function public.record_flock_movement(
  p_flock_id uuid, p_source_shed_id uuid, p_destination_shed_id uuid,
  p_movement_date date, p_bird_count integer, p_submission_id uuid, p_request_id uuid
)
returns uuid
language sql
security invoker
set search_path = ''
return farm_private.record_flock_movement(p_flock_id, p_source_shed_id, p_destination_shed_id,
  p_movement_date, p_bird_count, p_submission_id, p_request_id);

revoke all on function farm_private.record_flock_movement(uuid, uuid, uuid, date, integer, uuid, uuid),
  public.record_flock_movement(uuid, uuid, uuid, date, integer, uuid, uuid)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.record_flock_movement(uuid, uuid, uuid, date, integer, uuid, uuid),
  public.record_flock_movement(uuid, uuid, uuid, date, integer, uuid, uuid) to authenticated;

-- Arrival retries compare only the original placements.
create or replace function farm_private.register_flock(
  p_batch_code text,
  p_breed_id uuid,
  p_arrival_date date,
  p_age_at_arrival integer,
  p_age_unit text,
  p_birds_housed integer,
  p_placements jsonb,
  p_submission_id uuid,
  p_request_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  batch_label text := btrim(p_batch_code);
  registration_id uuid;
  normalized_placements jsonb;
  placement_count bigint;
  distinct_sheds bigint;
  placement_total bigint;
  min_bird_count integer;
  previous_flock public.flocks%rowtype;
  previous_placements jsonb;
begin
  if actor_id is null or not public.has_permission('flocks.create') then
    raise exception using errcode = '42501', message = 'Flock registration permission is required.';
  end if;

  if batch_label is null or char_length(batch_label) not between 1 and 120
    or batch_label ~ '^[[:space:]]|[[:space:]]$'
    or p_breed_id is null or p_arrival_date is null
    or p_arrival_date not between date '0001-01-01' and date '9999-12-31'
    or p_age_at_arrival is null or p_age_at_arrival < 0
    or p_age_unit is null or p_age_unit not in ('days', 'weeks')
    or p_birds_housed is null or p_birds_housed <= 0
    or p_submission_id is null or p_request_id is null
    or jsonb_typeof(p_placements) is distinct from 'array'
  then
    raise exception using errcode = '22023', message = 'Invalid flock registration details.';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_placements) as placement(value)
    where jsonb_typeof(placement.value -> 'shedId') is distinct from 'string'
      or jsonb_typeof(placement.value -> 'birdCount') is distinct from 'number'
  ) then
    raise exception using errcode = '22023', message = 'Each placement requires a shed and bird count.';
  end if;

  begin
    select count(*), count(distinct "shedId"), sum("birdCount"), min("birdCount"),
      jsonb_agg(jsonb_build_object('shedId', "shedId", 'birdCount', "birdCount") order by "shedId")
    into placement_count, distinct_sheds, placement_total, min_bird_count, normalized_placements
    from jsonb_to_recordset(p_placements) as placement("shedId" uuid, "birdCount" integer);
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception using errcode = '22023', message = 'Invalid shed identifier or bird count.';
  end;

  if placement_count = 0 or distinct_sheds <> placement_count
    or min_bird_count <= 0 or placement_total <> p_birds_housed
  then
    raise exception using errcode = '22023', message = 'Place every housed bird across distinct sheds.';
  end if;

  insert into public.flocks (
    batch_code, breed_id, arrival_date, age_at_arrival, age_unit, birds_housed, created_by, submission_id
  ) values (
    batch_label, p_breed_id, p_arrival_date, p_age_at_arrival, p_age_unit, p_birds_housed, actor_id, p_submission_id
  )
  on conflict (created_by, submission_id) do nothing
  returning id into registration_id;

  if registration_id is null then
    select * into strict previous_flock
    from public.flocks f
    where f.created_by = actor_id and f.submission_id = p_submission_id;

    select jsonb_agg(jsonb_build_object('shedId', fp.shed_id, 'birdCount', fp.bird_count) order by fp.shed_id)
    into previous_placements
    from public.flock_placements fp
    where fp.flock_id = previous_flock.id and fp.bird_count > 0;

    if row(previous_flock.batch_code, previous_flock.breed_id, previous_flock.arrival_date,
        previous_flock.age_at_arrival, previous_flock.age_unit, previous_flock.birds_housed, previous_placements)
      is distinct from row(batch_label, p_breed_id, p_arrival_date, p_age_at_arrival,
        p_age_unit, p_birds_housed, normalized_placements)
    then
      raise exception using errcode = 'P0409', message = 'Submission already exists with different flock details.';
    end if;
    return previous_flock.id;
  end if;

  insert into public.flock_placements (flock_id, shed_id, bird_count)
  select registration_id, "shedId", "birdCount"
  from jsonb_to_recordset(normalized_placements) as placement("shedId" uuid, "birdCount" integer);

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (
    actor_id, 'flock.registered', 'flock', registration_id::text, p_request_id,
    jsonb_build_object('batchCode', batch_label, 'birdsHoused', p_birds_housed)
  );
  return registration_id;
exception when foreign_key_violation then
  raise exception using errcode = '22023', message = 'Select an existing breed and sheds.';
end;
$$;
