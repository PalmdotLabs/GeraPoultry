alter table public.flock_mortality
  add column corrected_bird_count integer check (corrected_bird_count > 0),
  add column correction_version integer not null default 0 check (correction_version >= 0);

grant select (id, corrected_bird_count, correction_version)
  on public.flock_mortality to authenticated;

create unique index audit_events_mortality_correction_submission_idx
  on public.audit_events (actor_id, (metadata->>'submissionId'))
  where action = 'flock.mortality.corrected';

create function farm_private.correct_flock_mortality(
  p_flock_id uuid, p_mortality_id uuid, p_expected_version integer,
  p_bird_count integer, p_reason text, p_submission_id uuid, p_request_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  reason text := nullif(btrim(p_reason), '');
  entry public.flock_mortality%rowtype;
  replay public.audit_events%rowtype;
  prior_count integer;
  remaining_birds integer;
begin
  if not exists (
    select 1 from public.profiles p where p.id = actor
      and public.is_active_authoritative_admin(p.id, p.is_active)
  ) then
    raise exception using errcode = '42501', message = 'Only a system administrator can correct mortality.';
  end if;

  if p_flock_id is null or p_mortality_id is null or p_expected_version is null
    or p_expected_version < 0 or p_bird_count is null or p_bird_count <= 0
    or reason is null or char_length(reason) > 500
    or p_submission_id is null or p_request_id is null
  then
    raise exception using errcode = '22023', message = 'Enter a positive corrected count and a reason.';
  end if;

  select * into entry from public.flock_mortality m
    where m.id = p_mortality_id and m.flock_id = p_flock_id for update;
  if not found then
    raise exception using errcode = 'P0404', message = 'Mortality entry not found for this flock.';
  end if;

  select * into replay from public.audit_events a
    where a.actor_id = actor and a.action = 'flock.mortality.corrected'
      and a.metadata->>'submissionId' = p_submission_id::text;
  if found then
    if row(replay.target_id, replay.metadata->>'previousVersion', replay.metadata->>'birdCount', replay.metadata->>'reason')
      is distinct from row(p_mortality_id::text, p_expected_version::text, p_bird_count::text, reason)
    then
      raise exception using errcode = 'P0409', message = 'Submission already exists with a different correction.';
    end if;
    return entry.id;
  end if;

  if entry.correction_version <> p_expected_version then
    raise exception using errcode = 'P0409', message = 'This entry changed. Reload before correcting it.';
  end if;
  prior_count := coalesce(entry.corrected_bird_count, entry.bird_count);
  if prior_count = p_bird_count then
    raise exception using errcode = '22023', message = 'Enter a count different from the current count.';
  end if;

  update public.flock_placements fp
    set live_bird_count = (fp.live_bird_count::bigint + prior_count - p_bird_count)::integer
    where fp.flock_id = entry.flock_id and fp.shed_id = entry.shed_id
      and fp.live_bird_count::bigint + prior_count - p_bird_count between 0 and 2147483647
    returning live_bird_count into remaining_birds;
  if not found then
    raise exception using errcode = 'P0409', message = 'The corrected count would exceed the live birds available in this shed.';
  end if;

  update public.flock_mortality set corrected_bird_count = p_bird_count,
      correction_version = entry.correction_version + 1
    where id = entry.id;

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'flock.mortality.corrected', 'flock_mortality', entry.id::text, p_request_id,
    jsonb_build_object('flockId', entry.flock_id, 'shedId', entry.shed_id,
      'recordedDate', entry.recorded_date, 'previousVersion', p_expected_version,
      'previousBirdCount', prior_count, 'birdCount', p_bird_count,
      'remainingBirds', remaining_birds, 'reason', reason, 'submissionId', p_submission_id));
  return entry.id;
exception when unique_violation then
  raise exception using errcode = 'P0409', message = 'Correction submission already exists. Reload before retrying.';
end;
$$;

create function public.correct_flock_mortality(
  p_flock_id uuid, p_mortality_id uuid, p_expected_version integer,
  p_bird_count integer, p_reason text, p_submission_id uuid, p_request_id uuid
)
returns uuid
language sql
security invoker
set search_path = ''
return farm_private.correct_flock_mortality(
  p_flock_id, p_mortality_id, p_expected_version, p_bird_count, p_reason, p_submission_id, p_request_id
);

revoke all on function farm_private.correct_flock_mortality(uuid, uuid, integer, integer, text, uuid, uuid),
  public.correct_flock_mortality(uuid, uuid, integer, integer, text, uuid, uuid)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.correct_flock_mortality(uuid, uuid, integer, integer, text, uuid, uuid),
  public.correct_flock_mortality(uuid, uuid, integer, integer, text, uuid, uuid) to authenticated;

create or replace function public.get_flock_mortality_report(p_from date, p_to date, p_offset integer)
returns table (entries jsonb, row_count text, birds_lost text)
language sql stable security invoker set search_path = ''
as $$
  with daily as materialized (
    select m.recorded_date, m.flock_id, f.batch_code, m.shed_id, s.name as shed_name,
      sum(coalesce(m.corrected_bird_count, m.bird_count)) as birds_lost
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
