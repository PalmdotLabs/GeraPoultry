alter table public.medicine_purchases
  add column corrected_purchase_cost numeric check (corrected_purchase_cost >= 0 and corrected_purchase_cost < 'Infinity'::numeric),
  add column correction_version integer not null default 0 check (correction_version >= 0);

grant select (id, corrected_purchase_cost, correction_version)
  on public.medicine_purchases to authenticated;

create unique index audit_events_medicine_purchase_cost_correction_submission_idx
  on public.audit_events (actor_id, (metadata->>'submissionId'))
  where action = 'medicine.purchase.cost.corrected';

create function farm_private.correct_medicine_purchase_cost(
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
  purchase_cost numeric;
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
  purchase_cost := p_purchase_cost::numeric;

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
      or (replay.metadata->>'purchaseCost')::numeric is distinct from purchase_cost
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
  if previous_cost = purchase_cost then
    raise exception using errcode = '22023', message = 'Enter a cost different from the current purchase cost.';
  end if;

  update public.medicine_purchases set corrected_purchase_cost = purchase_cost,
      correction_version = entry.correction_version + 1
    where id = entry.id;

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'medicine.purchase.cost.corrected', 'medicine_purchase', entry.id::text, p_request_id,
    jsonb_build_object('itemType', case when entry.vaccine_id is null then 'medicine' else 'vaccine' end,
      'previousVersion', p_expected_version, 'previousPurchaseCost', previous_cost,
      'purchaseCost', purchase_cost, 'reason', reason, 'submissionId', p_submission_id));
  return entry.id;
exception when unique_violation then
  raise exception using errcode = 'P0409', message = 'Correction submission already exists. Reload before retrying.';
end;
$$;

create function public.correct_medicine_purchase_cost(
  p_purchase_id uuid, p_expected_version integer,
  p_purchase_cost text, p_reason text, p_submission_id uuid, p_request_id uuid
)
returns uuid
language sql
security invoker
set search_path = ''
return farm_private.correct_medicine_purchase_cost(
  p_purchase_id, p_expected_version, p_purchase_cost, p_reason, p_submission_id, p_request_id
);

revoke all on function farm_private.correct_medicine_purchase_cost(uuid, integer, text, text, uuid, uuid),
  public.correct_medicine_purchase_cost(uuid, integer, text, text, uuid, uuid)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.correct_medicine_purchase_cost(uuid, integer, text, text, uuid, uuid),
  public.correct_medicine_purchase_cost(uuid, integer, text, text, uuid, uuid) to authenticated;

create or replace view public.medicine_purchase_history with (security_invoker = true) as
select p.id,case when p.vaccine_id is null then 'Medicine' else 'Vaccine' end as item_type,
  coalesce(m.name,v.name) as item_name,s.name as supplier_name,p.purchased_on,
  trim_scale(p.quantity)::text as quantity,
  coalesce(p.corrected_purchase_cost,p.purchase_cost)::text as purchase_cost,
  p.purchase_cost::text as original_purchase_cost,p.correction_version
from public.medicine_purchases p join public.suppliers s on s.id=p.supplier_id
left join public.medicines m on m.id=p.medicine_id left join public.vaccines v on v.id=p.vaccine_id;
