insert into public.permissions (code, name, description) values
  ('feed.production.read', 'Read feed production', 'View feed batches, their costs and finished-feed stock.'),
  ('feed.production.create', 'Record feed production', 'Post a feed batch and consume ingredients.');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'admin' and r.is_system
  and p.code in ('feed.production.read', 'feed.production.create');

create policy feed_formulas_production_setup on public.feed_formulas for select to authenticated
using ((select public.has_permission('feed.production.create')));
create policy feed_formula_versions_production_setup on public.feed_formula_versions for select to authenticated
using ((select public.has_permission('feed.production.create')));

create table public.feed_batches (
  id uuid primary key default gen_random_uuid(),
  formula_version_id uuid not null references public.feed_formula_versions(id),
  produced_on date not null check (produced_on between date '0001-01-01' and date '9999-12-31'),
  produced_kg numeric not null check (produced_kg > 0 and produced_kg < 'Infinity'::numeric),
  ingredient_cost numeric not null default 0 check (ingredient_cost >= 0 and ingredient_cost < 'Infinity'::numeric),
  ingredient_snapshot jsonb not null default '[]'::jsonb,
  created_by uuid not null references public.profiles(id),
  submission_id uuid not null,
  unique (created_by, submission_id)
);
create index feed_batches_version_idx on public.feed_batches (formula_version_id);
create index feed_batches_date_idx on public.feed_batches (produced_on desc, id);

alter table public.feed_batches enable row level security;
revoke all on public.feed_batches from public, anon, authenticated;
grant select (id, formula_version_id, produced_on, produced_kg, ingredient_cost, ingredient_snapshot)
  on public.feed_batches to authenticated;
create policy feed_batches_read on public.feed_batches for select to authenticated
using ((select public.has_permission('feed.production.read')));
create policy feed_formulas_production_read on public.feed_formulas for select to authenticated
using ((select public.has_permission('feed.production.read')));
create policy feed_formula_versions_production_read on public.feed_formula_versions for select to authenticated
using ((select public.has_permission('feed.production.read')));

create table farm_private.feed_ingredient_uses (
  batch_id uuid not null references public.feed_batches(id),
  ingredient_id uuid not null references public.feed_ingredients(id),
  quantity_kg numeric not null check (quantity_kg > 0),
  cost numeric not null check (cost >= 0),
  primary key (batch_id, ingredient_id)
);
create index feed_ingredient_uses_ingredient_idx on farm_private.feed_ingredient_uses (ingredient_id);
alter table farm_private.feed_ingredient_uses enable row level security;
revoke all on farm_private.feed_ingredient_uses from public, anon, authenticated;

create function farm_private.ingredient_balance(p_ingredient_id uuid)
returns table (quantity numeric, value numeric)
language sql stable security invoker set search_path = ''
as $$
  select coalesce(r.quantity, 0) - coalesce(u.quantity, 0),
    coalesce(r.value, 0) - coalesce(u.value, 0)
  from (select sum(quantity_kg) as quantity, sum(purchase_cost) as value
    from public.ingredient_purchases where ingredient_id = p_ingredient_id) r
  cross join (select sum(quantity_kg) as quantity, sum(cost) as value
    from farm_private.feed_ingredient_uses where ingredient_id = p_ingredient_id) u;
$$;
revoke all on function farm_private.ingredient_balance(uuid) from public, anon, authenticated;

create function farm_private.stock_quantity_kg(p_ingredient_id uuid)
returns numeric language sql stable security definer set search_path = ''
as $$
  select b.quantity from farm_private.ingredient_balance(p_ingredient_id) b
  where (select auth.uid()) is not null and (select public.has_permission('purchases.read'));
$$;
revoke all on function farm_private.stock_quantity_kg(uuid) from public, anon, authenticated;
grant execute on function farm_private.stock_quantity_kg(uuid) to authenticated;

create or replace view public.feed_ingredient_stock with (security_invoker = true) as
select i.id, i.name, trim_scale(b.quantity)::text as quantity_kg,
  i.low_stock_kg::text as low_stock_kg, b.quantity < i.low_stock_kg as low_stock
from public.feed_ingredients i
cross join lateral (select farm_private.stock_quantity_kg(i.id) as quantity) b
where (select public.has_permission('purchases.read'));

create view public.feed_batch_history with (security_invoker = true) as
select b.id, f.name, v.version, b.produced_on, trim_scale(b.produced_kg)::text as produced_kg,
  round(b.ingredient_cost, 2)::text as ingredient_cost,
  round(round(b.ingredient_cost, 160) / b.produced_kg, 2)::text as cost_per_kg,
  (select jsonb_agg(line || jsonb_build_object(
      'unitCost', round((line->>'unitCost')::numeric, 2)::text,
      'cost', round((line->>'cost')::numeric, 2)::text) order by position)
    from jsonb_array_elements(b.ingredient_snapshot) with ordinality as parts(line, position)) as ingredient_snapshot
from public.feed_batches b
join public.feed_formula_versions v on v.id = b.formula_version_id
join public.feed_formulas f on f.id = v.formula_id;

create view public.finished_feed_stock with (security_invoker = true) as
select f.id, f.name, trim_scale(sum(b.produced_kg))::text as quantity_kg
from public.feed_batches b
join public.feed_formula_versions v on v.id = b.formula_version_id
join public.feed_formulas f on f.id = v.formula_id
group by f.id, f.name;

revoke all on public.feed_batch_history, public.finished_feed_stock from public, anon, authenticated;
grant select on public.feed_batch_history, public.finished_feed_stock to authenticated;

-- A receipt and a batch update the same ingredient row before changing its ledger.
-- The row update also forces a retry on stale higher-isolation snapshots.
create function farm_private.serialize_ingredient_receipt()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.feed_ingredients set low_stock_kg = low_stock_kg where id = new.ingredient_id;
  return new;
end;
$$;
revoke all on function farm_private.serialize_ingredient_receipt() from public, anon, authenticated;
create trigger ingredient_purchase_serialize before insert on public.ingredient_purchases
for each row execute function farm_private.serialize_ingredient_receipt();

create function farm_private.record_feed_batch(
  p_formula_version_id uuid, p_produced_on date, p_produced_kg text,
  p_submission_id uuid, p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  target numeric;
  recipe public.feed_formula_versions;
  batch uuid;
  existing public.feed_batches;
  part record;
  available_kg numeric;
  available_value numeric;
  used_cost numeric;
  total_cost numeric := 0;
  snapshot jsonb := '[]'::jsonb;
begin
  if actor is null or not public.has_permission('feed.production.create') then
    raise exception using errcode = '42501', message = 'Feed production permission is required.';
  end if;
  if p_formula_version_id is null or p_produced_on is null
    or p_produced_on not between date '0001-01-01' and date '9999-12-31'
    or p_produced_kg is null or char_length(p_produced_kg) > 40
    or p_produced_kg !~ '^[0-9]+([.][0-9]+)?$' or p_produced_kg !~ '[1-9]'
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter a formula version, production date and positive batch weight.';
  end if;
  target := p_produced_kg::numeric;
  select * into recipe from public.feed_formula_versions where id = p_formula_version_id;
  if not found then
    raise exception using errcode = 'P0404', message = 'Feed formula version not found.';
  end if;

  insert into public.feed_batches (formula_version_id, produced_on, produced_kg, created_by, submission_id)
  values (p_formula_version_id, p_produced_on, target, actor, p_submission_id)
  on conflict (created_by, submission_id) do nothing returning id into batch;
  if batch is null then
    select * into strict existing from public.feed_batches where created_by = actor and submission_id = p_submission_id;
    if row(existing.formula_version_id, existing.produced_on, existing.produced_kg)
        is distinct from row(p_formula_version_id, p_produced_on, target) then
      raise exception using errcode = 'P0409', message = 'Submission already exists with different batch details.';
    end if;
    return existing.id;
  end if;

  -- Round cumulative weights so scaled portions always add to the target.
  -- Order by ingredient ID so overlapping recipes acquire locks consistently.
  for part in
    with weights as (
      select r."ingredientId" as id, r."ingredientName" as name, r."quantityKg"::numeric as kg
      from jsonb_to_recordset(recipe.composition) as r("ingredientId" uuid, "ingredientName" text, "quantityKg" text)
    ), boundaries as (
      select id, name, round(round(target * sum(kg) over (order by id), 160) / recipe.basis_kg, 96) as boundary
      from weights
    )
    select id, name, boundary - lag(boundary, 1, 0::numeric) over (order by id) as required_kg
    from boundaries order by id
  loop
    update public.feed_ingredients set low_stock_kg = low_stock_kg where id = part.id;
    if not found then
      raise exception using errcode = 'P0409', message = 'A recipe ingredient is unavailable.';
    end if;
    select b.quantity, b.value into available_kg, available_value from farm_private.ingredient_balance(part.id) b;
    if available_kg < part.required_kg then
      raise exception using errcode = 'P0409', message = format(
        'Insufficient %s. Need %s kg and have %s kg.', part.name,
        trim_scale(part.required_kg), trim_scale(available_kg));
    end if;
    if part.required_kg = available_kg then
      used_cost := available_value;
    else
      used_cost := least(available_value, round(round(available_value * part.required_kg, 240) / available_kg, 120));
    end if;
    insert into farm_private.feed_ingredient_uses (batch_id, ingredient_id, quantity_kg, cost)
    values (batch, part.id, part.required_kg, used_cost);
    total_cost := total_cost + used_cost;
    snapshot := snapshot || jsonb_build_array(jsonb_build_object(
      'ingredientId', part.id, 'ingredientName', part.name,
      'quantityKg', trim_scale(part.required_kg)::text,
      'unitCost', trim_scale(round(round(available_value, 240) / available_kg, 120))::text,
      'cost', trim_scale(used_cost)::text));
  end loop;

  update public.feed_batches set ingredient_cost = total_cost, ingredient_snapshot = snapshot where id = batch;
  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'feed.batch.recorded', 'feed_batch', batch::text, p_request_id,
    jsonb_build_object('formulaVersionId', p_formula_version_id, 'producedOn', p_produced_on,
      'producedKg', target, 'ingredientCost', total_cost));
  return batch;
end;
$$;

create function public.record_feed_batch(
  p_formula_version_id uuid, p_produced_on date, p_produced_kg text, p_submission_id uuid, p_request_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_feed_batch(p_formula_version_id, p_produced_on, p_produced_kg, p_submission_id, p_request_id);

revoke all on function farm_private.record_feed_batch(uuid, date, text, uuid, uuid),
  public.record_feed_batch(uuid, date, text, uuid, uuid) from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.record_feed_batch(uuid, date, text, uuid, uuid),
  public.record_feed_batch(uuid, date, text, uuid, uuid) to authenticated;
