-- Keep the stage submitted at arrival for replay checks after later stage changes.
-- Current stage is still read from flock_stages.
alter table public.flocks add column initial_stage text;

drop function public.register_flock(text, uuid, date, integer, text, integer, jsonb, uuid, uuid);
drop function public.register_flock_with_purchase(text, uuid, date, integer, text, integer, jsonb, uuid, date, text, uuid, uuid);
drop function farm_private.register_flock(text, uuid, date, integer, text, integer, jsonb, uuid, uuid);
drop function farm_private.register_flock_with_purchase(text, uuid, date, integer, text, integer, jsonb, uuid, date, text, uuid, uuid);

create function farm_private.register_flock(
  p_batch_code text,
  p_breed_id uuid,
  p_arrival_date date,
  p_age_at_arrival integer,
  p_age_unit text,
  p_birds_housed integer,
  p_placements jsonb,
  p_submission_id uuid,
  p_request_id uuid,
  p_initial_stage text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  initial_stage_label text := btrim(p_initial_stage);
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

  if initial_stage_label is not null and not public.has_permission('flocks.stage.create') then
    raise exception using errcode = '42501', message = 'Flock stage permission is required.';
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
    batch_code, breed_id, arrival_date, age_at_arrival, age_unit, birds_housed, created_by, submission_id, initial_stage
  ) values (
    batch_label, p_breed_id, p_arrival_date, p_age_at_arrival, p_age_unit, p_birds_housed, actor_id, p_submission_id, initial_stage_label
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
        previous_flock.age_at_arrival, previous_flock.age_unit, previous_flock.birds_housed, previous_placements,
        previous_flock.initial_stage)
      is distinct from row(batch_label, p_breed_id, p_arrival_date, p_age_at_arrival,
        p_age_unit, p_birds_housed, normalized_placements, initial_stage_label)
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
  if initial_stage_label is not null then
    perform farm_private.record_flock_stage(
      registration_id, initial_stage_label, p_submission_id, p_request_id
    );
  end if;
  return registration_id;
exception when foreign_key_violation then
  raise exception using errcode = '22023', message = 'Select an existing breed and sheds.';
end;
$$;

create function farm_private.register_flock_with_purchase(
  p_batch_code text,p_breed_id uuid,p_arrival_date date,p_age_at_arrival integer,p_age_unit text,p_birds_housed integer,
  p_placements jsonb,p_supplier_id uuid,p_purchased_on date,p_purchase_cost text,p_submission_id uuid,p_request_id uuid,
  p_initial_stage text default null
)
returns uuid language plpgsql security definer set search_path=''
as $$
declare flock uuid;
begin
  if auth.uid() is null or not public.has_permission('purchases.create') then
    raise exception using errcode='42501',message='Purchase recording permission is required.';
  end if;
  flock := farm_private.register_flock(p_batch_code,p_breed_id,p_arrival_date,p_age_at_arrival,p_age_unit,
    p_birds_housed,p_placements,p_submission_id,p_request_id,p_initial_stage);
  perform farm_private.insert_chick_purchase(flock,p_supplier_id,p_purchased_on,p_purchase_cost,p_submission_id,p_request_id);
  return flock;
end;
$$;

create function public.register_flock(
  p_batch_code text,
  p_breed_id uuid,
  p_arrival_date date,
  p_age_at_arrival integer,
  p_age_unit text,
  p_birds_housed integer,
  p_placements jsonb,
  p_submission_id uuid,
  p_request_id uuid,
  p_initial_stage text default null
)
returns uuid
language sql
security invoker
set search_path = ''
return farm_private.register_flock(
  p_batch_code, p_breed_id, p_arrival_date, p_age_at_arrival,
  p_age_unit, p_birds_housed, p_placements, p_submission_id, p_request_id, p_initial_stage
);

create function public.register_flock_with_purchase(
  p_batch_code text,p_breed_id uuid,p_arrival_date date,p_age_at_arrival integer,p_age_unit text,p_birds_housed integer,
  p_placements jsonb,p_supplier_id uuid,p_purchased_on date,p_purchase_cost text,p_submission_id uuid,p_request_id uuid,
  p_initial_stage text default null
)
returns uuid
language sql security invoker set search_path=''
return farm_private.register_flock_with_purchase(p_batch_code, p_breed_id, p_arrival_date, p_age_at_arrival, p_age_unit, p_birds_housed, p_placements, p_supplier_id, p_purchased_on, p_purchase_cost, p_submission_id, p_request_id, p_initial_stage);
revoke all on function public.register_flock(text, uuid, date, integer, text, integer, jsonb, uuid, uuid, text),
  public.register_flock_with_purchase(text, uuid, date, integer, text, integer, jsonb, uuid, date, text, uuid, uuid, text),
  farm_private.register_flock(text, uuid, date, integer, text, integer, jsonb, uuid, uuid, text),
  farm_private.register_flock_with_purchase(text, uuid, date, integer, text, integer, jsonb, uuid, date, text, uuid, uuid, text)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function public.register_flock(text, uuid, date, integer, text, integer, jsonb, uuid, uuid, text),
  public.register_flock_with_purchase(text, uuid, date, integer, text, integer, jsonb, uuid, date, text, uuid, uuid, text),
  farm_private.register_flock(text, uuid, date, integer, text, integer, jsonb, uuid, uuid, text),
  farm_private.register_flock_with_purchase(text, uuid, date, integer, text, integer, jsonb, uuid, date, text, uuid, uuid, text)
  to authenticated;
