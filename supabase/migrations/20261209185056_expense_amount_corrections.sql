alter table public.expenses
  add column corrected_amount numeric check (corrected_amount > 0 and corrected_amount < 'Infinity'::numeric),
  add column correction_version integer not null default 0 check (correction_version >= 0);

grant select (id, corrected_amount, correction_version)
  on public.expenses to authenticated;

create unique index audit_events_expense_amount_correction_submission_idx
  on public.audit_events (actor_id, (metadata->>'submissionId'))
  where action = 'expense.amount.corrected';

create function farm_private.correct_expense_amount(
  p_expense_id uuid, p_expected_version integer,
  p_amount text, p_reason text, p_submission_id uuid, p_request_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  reason text := nullif(btrim(p_reason), '');
  entry public.expenses%rowtype;
  replay public.audit_events%rowtype;
  expense_amount numeric;
  previous_amount numeric;
begin
  if not exists (
    select 1 from public.profiles p where p.id = actor
      and public.is_active_authoritative_admin(p.id, p.is_active)
  ) then
    raise exception using errcode = '42501', message = 'Only a system administrator can correct expenses.';
  end if;

  if p_expense_id is null or p_expected_version is null or p_expected_version < 0
    or p_amount is null or char_length(p_amount) > 40 or p_amount !~ '^[0-9]+([.][0-9]+)?$'
    or reason is null or char_length(reason) > 500
    or p_submission_id is null or p_request_id is null
  then
    raise exception using errcode = '22023', message = 'Enter a positive corrected amount and a reason.';
  end if;
  expense_amount := p_amount::numeric;
  if expense_amount <= 0 then
    raise exception using errcode = '22023', message = 'Enter an expense amount greater than zero.';
  end if;

  select * into entry from public.expenses e where e.id = p_expense_id for update;
  if not found then
    raise exception using errcode = 'P0404', message = 'Expense entry not found.';
  end if;

  select * into replay from public.audit_events a
    where a.actor_id = actor and a.action = 'expense.amount.corrected'
      and a.metadata->>'submissionId' = p_submission_id::text;
  if found then
    if replay.target_id is distinct from p_expense_id::text
      or replay.metadata->>'previousVersion' is distinct from p_expected_version::text
      or (replay.metadata->>'amount')::numeric is distinct from expense_amount
      or replay.metadata->>'reason' is distinct from reason
    then
      raise exception using errcode = 'P0409', message = 'Submission already exists with a different correction.';
    end if;
    return entry.id;
  end if;

  if entry.correction_version <> p_expected_version then
    raise exception using errcode = 'P0409', message = 'This entry changed. Reload before correcting it.';
  end if;
  previous_amount := coalesce(entry.corrected_amount, entry.amount);
  if previous_amount = expense_amount then
    raise exception using errcode = '22023', message = 'Enter an amount different from the current amount.';
  end if;

  update public.expenses set corrected_amount = expense_amount,
      correction_version = entry.correction_version + 1
    where id = entry.id;

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'expense.amount.corrected', 'expense', entry.id::text, p_request_id,
    jsonb_build_object('previousVersion', p_expected_version,
      'previousAmount', previous_amount, 'amount', expense_amount,
      'reason', reason, 'submissionId', p_submission_id));
  return entry.id;
exception when unique_violation then
  raise exception using errcode = 'P0409', message = 'Correction submission already exists. Reload before retrying.';
end;
$$;

create function public.correct_expense_amount(
  p_expense_id uuid, p_expected_version integer,
  p_amount text, p_reason text, p_submission_id uuid, p_request_id uuid
)
returns uuid
language sql
security invoker
set search_path = ''
return farm_private.correct_expense_amount(
  p_expense_id, p_expected_version, p_amount, p_reason, p_submission_id, p_request_id
);

revoke all on function farm_private.correct_expense_amount(uuid, integer, text, text, uuid, uuid),
  public.correct_expense_amount(uuid, integer, text, text, uuid, uuid)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.correct_expense_amount(uuid, integer, text, text, uuid, uuid),
  public.correct_expense_amount(uuid, integer, text, text, uuid, uuid) to authenticated;

create or replace view public.expense_history with (security_invoker = true) as
select e.id, e.expense_date, c.name as category,
  coalesce(e.corrected_amount, e.amount)::text as amount,
  e.payment_method, e.remarks, e.amount::text as original_amount, e.correction_version
from public.expenses e join public.expense_categories c on c.id = e.category_id;

create or replace function public.get_daily_expense_totals(p_expense_date date)
returns table (category_id uuid, category_name text, total_amount text)
language sql stable security invoker set search_path = ''
as $$
  select e.category_id, c.name, sum(coalesce(e.corrected_amount, e.amount))::text
  from public.expenses e
  join public.expense_categories c on c.id = e.category_id
  where e.expense_date = p_expense_date
  group by e.category_id, c.name
  order by c.name;
$$;

create or replace view public.spending_report_entries with (security_invoker = true) as
select p.id as record_id, 'ingredient'::text as record_type, 'ingredient'::text as category_key,
  'Feed ingredients'::text as category_name, p.purchased_on as entry_date,
  p.ingredient as description, p.supplier as supplier, p.quantity_kg || ' kg' as quantity,
  p.purchase_cost as amount, null::text as payment_method, null::text as remarks
from public.ingredient_purchase_history p
union all
select p.id, lower(p.item_type), lower(p.item_type), p.item_type, p.purchased_on,
  p.item_name,p.supplier_name,p.quantity,p.purchase_cost,null,null
from public.medicine_purchase_history p
union all
select p.id,'chick','chick','Chicks',p.purchased_on,b.batch_code,s.name,
  b.birds_housed::text || ' birds',p.purchase_cost::text,null,null
from public.chick_purchases p join public.suppliers s on s.id=p.supplier_id
join lateral farm_private.chick_purchase_batch(p.flock_id) b on true
union all
select p.id,'egg','egg','Eggs',p.purchased_on,g.name,p.source_name,p.egg_count::text || ' eggs',p.purchase_cost,null,null
from public.egg_purchase_history p join public.egg_grades g on g.id=p.grade_id
union all
select p.id,'paper','paper','Paper trays',p.purchased_on,'Paper trays',p.supplier_name,
  p.quantity::text || ' trays',p.purchase_cost,null,null
from public.paper_tray_purchase_history p
union all
select e.id,'expense','expense:' || e.category_id::text,c.name,e.expense_date,c.name,null,null,
  coalesce(e.corrected_amount,e.amount)::text,e.payment_method,e.remarks
from public.expenses e join public.expense_categories c on c.id = e.category_id;
