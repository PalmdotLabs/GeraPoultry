create or replace function farm_private.correct_medicine_purchase_cost(
  p_purchase_id uuid, p_expected_version integer,
  p_purchase_cost text, p_reason text, p_submission_id uuid, p_request_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  reason text := nullif(btrim(p_reason), '');
  entry public.medicine_purchases%rowtype;
  replay public.audit_events%rowtype;
  corrected_cost numeric;
  previous_cost numeric;
begin
  if not exists (
    select 1 from public.profiles p where p.id = actor
      and public.is_active_authoritative_admin(p.id, p.is_active)
  ) then
    raise exception using errcode = '42501', message = 'Only a system administrator can correct medicine or vaccine purchases.';
  end if;

  if p_purchase_id is null or p_expected_version is null or p_expected_version < 0
    or p_purchase_cost is null or char_length(p_purchase_cost) > 40
    or p_purchase_cost !~ '^[0-9]+([.][0-9]+)?$'
    or reason is null or char_length(reason) > 500
    or p_submission_id is null or p_request_id is null
  then
    raise exception using errcode = '22023', message = 'Enter a nonnegative corrected purchase cost and a reason.';
  end if;
  corrected_cost := p_purchase_cost::numeric;

  select * into entry from public.medicine_purchases p where p.id = p_purchase_id for update;
  if not found then
    raise exception using errcode = 'P0404', message = 'Medicine or vaccine purchase not found.';
  end if;

  select * into replay from public.audit_events a
    where a.actor_id = actor and a.action = 'medicine.purchase.cost.corrected'
      and a.metadata->>'submissionId' = p_submission_id::text;
  if found then
    if replay.target_id is distinct from p_purchase_id::text
      or replay.metadata->>'previousVersion' is distinct from p_expected_version::text
      or (replay.metadata->>'purchaseCost')::numeric is distinct from corrected_cost
      or replay.metadata->>'reason' is distinct from reason
    then
      raise exception using errcode = 'P0409', message = 'Submission already exists with a different correction.';
    end if;
    return entry.id;
  end if;

  if entry.correction_version <> p_expected_version then
    raise exception using errcode = 'P0409', message = 'This entry changed. Reload before correcting it.';
  end if;
  previous_cost := coalesce(entry.corrected_purchase_cost, entry.purchase_cost);
  if previous_cost = corrected_cost then
    raise exception using errcode = '22023', message = 'Enter a cost different from the current purchase cost.';
  end if;

  update public.medicine_purchases set corrected_purchase_cost = corrected_cost,
      correction_version = entry.correction_version + 1
    where id = entry.id;

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'medicine.purchase.cost.corrected', 'medicine_purchase', entry.id::text, p_request_id,
    jsonb_build_object('itemType', case when entry.vaccine_id is null then 'medicine' else 'vaccine' end,
      'previousVersion', p_expected_version, 'previousPurchaseCost', previous_cost,
      'purchaseCost', corrected_cost, 'reason', reason, 'submissionId', p_submission_id));
  return entry.id;
exception when unique_violation then
  raise exception using errcode = 'P0409', message = 'Correction submission already exists. Reload before retrying.';
end;
$$;
