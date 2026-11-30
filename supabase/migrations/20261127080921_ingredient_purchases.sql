insert into public.permissions (code, name, description) values
  ('purchases.read', 'Read purchases', 'View purchase records and ingredient stock.'),
  ('purchases.create', 'Record purchases', 'Record authorized purchase receipts.');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'admin' and r.is_system and p.code in ('purchases.read', 'purchases.create');

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120 and name !~ '^[[:space:]]|[[:space:]]$')
);
create unique index suppliers_name_unique on public.suppliers (lower(name));

create table public.feed_ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120 and name !~ '^[[:space:]]|[[:space:]]$'),
  low_stock_kg numeric check (low_stock_kg >= 0 and low_stock_kg < 'Infinity'::numeric)
);
create unique index feed_ingredients_name_unique on public.feed_ingredients (lower(name));

create table public.ingredient_purchases (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null references public.feed_ingredients (id),
  supplier_id uuid not null references public.suppliers (id),
  purchased_on date not null check (purchased_on between date '0001-01-01' and date '9999-12-31'),
  quantity_kg numeric not null check (quantity_kg > 0 and quantity_kg < 'Infinity'::numeric),
  purchase_cost numeric not null check (purchase_cost >= 0 and purchase_cost < 'Infinity'::numeric),
  created_by uuid not null references public.profiles (id),
  submission_id uuid not null,
  unique (created_by, submission_id)
);
create index ingredient_purchases_date_idx on public.ingredient_purchases (purchased_on desc, id);
create index ingredient_purchases_ingredient_idx on public.ingredient_purchases (ingredient_id);
create index ingredient_purchases_supplier_idx on public.ingredient_purchases (supplier_id);

alter table public.suppliers enable row level security;
alter table public.feed_ingredients enable row level security;
alter table public.ingredient_purchases enable row level security;
revoke all on public.suppliers, public.feed_ingredients, public.ingredient_purchases from public, anon, authenticated;
grant select on public.suppliers, public.feed_ingredients to authenticated;
grant select (id, ingredient_id, supplier_id, purchased_on, quantity_kg, purchase_cost)
  on public.ingredient_purchases to authenticated;

create policy suppliers_read on public.suppliers for select to authenticated
using ((select public.has_permission('purchases.read') or public.has_permission('purchases.create')));
create policy feed_ingredients_read on public.feed_ingredients for select to authenticated
using ((select public.has_permission('purchases.read') or public.has_permission('purchases.create')));
create policy ingredient_purchases_read on public.ingredient_purchases for select to authenticated
using ((select public.has_permission('purchases.read')));

create view public.ingredient_purchase_history with (security_invoker = true) as
select p.id, p.purchased_on, i.name as ingredient, s.name as supplier,
  p.quantity_kg::text as quantity_kg, p.purchase_cost::text as purchase_cost
from public.ingredient_purchases p
join public.feed_ingredients i on i.id = p.ingredient_id
join public.suppliers s on s.id = p.supplier_id;

create view public.feed_ingredient_stock with (security_invoker = true) as
select i.id, i.name, coalesce(sum(p.quantity_kg), 0)::text as quantity_kg, i.low_stock_kg::text as low_stock_kg,
  coalesce(sum(p.quantity_kg), 0) < i.low_stock_kg as low_stock
from public.feed_ingredients i
left join public.ingredient_purchases p on p.ingredient_id = i.id
where (select public.has_permission('purchases.read'))
group by i.id;

revoke all on public.ingredient_purchase_history, public.feed_ingredient_stock from public, anon, authenticated;
grant select on public.ingredient_purchase_history, public.feed_ingredient_stock to authenticated;

create function farm_private.save_ingredient_purchase_setup(
  p_kind text, p_name text, p_request_id uuid, p_low_stock_kg text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  label text := btrim(p_name);
  threshold numeric;
  entry_id uuid;
  previous_threshold numeric;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p where p.id = auth.uid()
      and public.is_active_authoritative_admin(p.id, p.is_active)
  ) then
    raise exception using errcode = '42501', message = 'System administrator access is required.';
  end if;
  if p_kind is null or p_kind not in ('supplier','ingredient') or label is null
    or char_length(label) not between 1 and 120 or label ~ '^[[:space:]]|[[:space:]]$' or p_request_id is null
    or (p_low_stock_kg is not null and (p_kind <> 'ingredient'
      or char_length(p_low_stock_kg) > 40 or p_low_stock_kg !~ '^[0-9]+([.][0-9]+)?$')) then
    raise exception using errcode = '22023', message = 'Enter a name and a valid optional stock threshold.';
  end if;

  threshold := p_low_stock_kg::numeric;
  if p_kind = 'supplier' then
    insert into public.suppliers (name) values (label)
    on conflict (lower(name)) do nothing returning id into entry_id;
    if entry_id is null then
      return (select id from public.suppliers where lower(name) = lower(label));
    end if;
  else
    insert into public.feed_ingredients (name, low_stock_kg) values (label, threshold)
    on conflict (lower(name)) do nothing returning id into entry_id;
    if entry_id is null then
      select id, low_stock_kg into strict entry_id, previous_threshold
      from public.feed_ingredients where lower(name) = lower(label) for no key update;
      if previous_threshold is not distinct from threshold then
        return entry_id;
      end if;
      update public.feed_ingredients set low_stock_kg = threshold where id = entry_id;
    end if;
  end if;

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (auth.uid(), 'purchase.setup.saved', p_kind, entry_id::text, p_request_id,
    jsonb_build_object('name', label, 'previousLowStockKg', previous_threshold, 'lowStockKg', threshold));
  return entry_id;
end;
$$;

create function farm_private.record_ingredient_purchase(
  p_ingredient_id uuid, p_supplier_id uuid, p_purchased_on date,
  p_quantity_kg text, p_purchase_cost text, p_submission_id uuid, p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  quantity numeric;
  cost numeric;
  entry public.ingredient_purchases;
  entry_id uuid;
begin
  if actor is null or not public.has_permission('purchases.create') then
    raise exception using errcode = '42501', message = 'Purchase recording permission is required.';
  end if;
  if p_ingredient_id is null or p_supplier_id is null
    or p_purchased_on is null or p_purchased_on not between date '0001-01-01' and date '9999-12-31'
    or p_quantity_kg is null or char_length(p_quantity_kg) > 40 or p_quantity_kg !~ '^[0-9]+([.][0-9]+)?$'
    or p_purchase_cost is null or char_length(p_purchase_cost) > 40 or p_purchase_cost !~ '^[0-9]+([.][0-9]+)?$'
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter an ingredient, supplier, date, quantity and purchase cost.';
  end if;
  quantity := p_quantity_kg::numeric;
  cost := p_purchase_cost::numeric;
  if quantity <= 0 then
    raise exception using errcode = '22023', message = 'Enter a quantity greater than zero.';
  end if;

  insert into public.ingredient_purchases
    (ingredient_id, supplier_id, purchased_on, quantity_kg, purchase_cost, created_by, submission_id)
  values (p_ingredient_id, p_supplier_id, p_purchased_on, quantity, cost, actor, p_submission_id)
  on conflict (created_by, submission_id) do nothing returning id into entry_id;
  if entry_id is null then
    select * into strict entry from public.ingredient_purchases
    where created_by = actor and submission_id = p_submission_id;
    if row(entry.ingredient_id, entry.supplier_id, entry.purchased_on, entry.quantity_kg, entry.purchase_cost)
       is distinct from row(p_ingredient_id, p_supplier_id, p_purchased_on, quantity, cost) then
      raise exception using errcode = 'P0409', message = 'Submission already exists with different purchase details.';
    end if;
    return entry.id;
  end if;

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'ingredient.purchase.recorded', 'ingredient_purchase', entry_id::text, p_request_id,
    jsonb_build_object('ingredientId', p_ingredient_id, 'supplierId', p_supplier_id,
      'purchasedOn', p_purchased_on, 'quantityKg', quantity, 'purchaseCost', cost));
  return entry_id;
exception when foreign_key_violation then
  raise exception using errcode = 'P0404', message = 'Ingredient or supplier not found.';
end;
$$;

create function public.save_ingredient_purchase_setup(
  p_kind text, p_name text, p_request_id uuid, p_low_stock_kg text default null
)
returns uuid language sql security invoker set search_path = ''
return farm_private.save_ingredient_purchase_setup(p_kind, p_name, p_request_id, p_low_stock_kg);

create function public.record_ingredient_purchase(
  p_ingredient_id uuid, p_supplier_id uuid, p_purchased_on date,
  p_quantity_kg text, p_purchase_cost text, p_submission_id uuid, p_request_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_ingredient_purchase(
  p_ingredient_id, p_supplier_id, p_purchased_on, p_quantity_kg, p_purchase_cost, p_submission_id, p_request_id);

revoke all on function farm_private.save_ingredient_purchase_setup(text, text, uuid, text),
  public.save_ingredient_purchase_setup(text, text, uuid, text),
  farm_private.record_ingredient_purchase(uuid, uuid, date, text, text, uuid, uuid),
  public.record_ingredient_purchase(uuid, uuid, date, text, text, uuid, uuid)
from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.save_ingredient_purchase_setup(text, text, uuid, text),
  public.save_ingredient_purchase_setup(text, text, uuid, text),
  farm_private.record_ingredient_purchase(uuid, uuid, date, text, text, uuid, uuid),
  public.record_ingredient_purchase(uuid, uuid, date, text, text, uuid, uuid) to authenticated;
