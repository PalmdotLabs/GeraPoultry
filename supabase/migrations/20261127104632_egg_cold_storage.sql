insert into public.permissions (code, name, description)
values ('eggs.stock.move', 'Move egg stock', 'Transfer eggs into cold storage and recover eggs to available stock.');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'admin' and r.is_system and p.code = 'eggs.stock.move';

create policy egg_grades_stock_move on public.egg_grades for select to authenticated
using ((select public.has_permission('eggs.stock.move')));
create policy egg_stock_settings_move on public.egg_stock_settings for select to authenticated
using ((select public.has_permission('eggs.stock.move')));

create table public.egg_storage_movements (
  id uuid primary key default gen_random_uuid(),
  grade_id uuid not null references public.egg_grades(id),
  moved_on date not null check (moved_on between date '0001-01-01' and date '9999-12-31'),
  direction text not null check (direction in ('store', 'recover')),
  egg_count integer not null check (egg_count > 0),
  dirty_only boolean not null,
  farm_count integer not null default 0 check (farm_count between 0 and egg_count),
  dirty_count integer not null default 0 check (dirty_count between 0 and farm_count),
  created_by uuid not null references public.profiles(id),
  submission_id uuid not null,
  unique (created_by, submission_id)
);
create index egg_storage_movements_grade_idx on public.egg_storage_movements (grade_id);
create index egg_storage_movements_date_idx on public.egg_storage_movements (moved_on desc, id);
alter table public.egg_storage_movements enable row level security;
revoke all on public.egg_storage_movements from public, anon, authenticated;
grant select (id, grade_id, moved_on, direction, egg_count, dirty_only, farm_count, dirty_count)
  on public.egg_storage_movements to authenticated;
create policy egg_storage_movements_read on public.egg_storage_movements for select to authenticated
using ((select public.has_permission('eggs.stock.read')));
create policy egg_grades_stock_read on public.egg_grades for select to authenticated
using ((select public.has_permission('eggs.stock.read')));

create table farm_private.egg_storage_allocations (
  movement_id uuid not null references public.egg_storage_movements(id),
  collection_id uuid references public.egg_collections(id),
  purchase_id uuid references public.egg_purchases(id),
  dirty boolean not null,
  cold_delta integer not null check (cold_delta <> 0),
  check (num_nonnulls(collection_id, purchase_id) = 1),
  check (not dirty or collection_id is not null),
  unique nulls not distinct (movement_id, collection_id, purchase_id, dirty)
);
create index egg_storage_allocations_collection_idx on farm_private.egg_storage_allocations (collection_id) where collection_id is not null;
create index egg_storage_allocations_purchase_idx on farm_private.egg_storage_allocations (purchase_id) where purchase_id is not null;
alter table farm_private.egg_storage_allocations enable row level security;
revoke all on farm_private.egg_storage_allocations from public, anon, authenticated;

create view farm_private.egg_lot_balances with (security_invoker = true) as
with receipts as (
  select c.grade_id, c.id as receipt_id, c.collection_date as received_on, false as purchased,
    q.dirty, q.quantity
  from public.egg_collections c
  cross join lateral (values (false, c.good_egg_count), (true, c.dirty_egg_count)) q(dirty, quantity)
  where q.quantity > 0
  union all
  select p.grade_id, p.id, p.purchased_on, true, false, p.egg_count
  from public.egg_purchases p
), cold as (
  select coalesce(a.collection_id, a.purchase_id) as receipt_id, a.purchase_id is not null as purchased,
    a.dirty, sum(a.cold_delta) as quantity
  from farm_private.egg_storage_allocations a
  group by 1, 2, 3
)
select r.grade_id, r.receipt_id, r.received_on, r.purchased, r.dirty,
  r.quantity - coalesce(c.quantity, 0) as available_eggs, coalesce(c.quantity, 0) as cold_eggs
from receipts r left join cold c using (receipt_id, purchased, dirty);
revoke all on farm_private.egg_lot_balances from public, anon, authenticated;

create function farm_private.get_egg_storage_stock()
returns table (
  grade_id uuid, grade_name text, location text, farm_good_count text,
  farm_dirty_count text, purchased_count text, stock_count text
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_permission('eggs.stock.read') then
    raise exception using errcode = '42501', message = 'Egg stock read permission is required.';
  end if;
  return query
  with totals as (
    select b.grade_id, n.location,
      sum(n.quantity) filter (where not b.purchased and not b.dirty) as good,
      sum(n.quantity) filter (where b.dirty) as dirty,
      sum(n.quantity) filter (where b.purchased) as bought
    from farm_private.egg_lot_balances b
    cross join lateral (values ('available', b.available_eggs), ('cold', b.cold_eggs)) n(location, quantity)
    group by b.grade_id, n.location
  )
  select g.id, g.name, stock_location.name, coalesce(t.good, 0)::text,
    coalesce(t.dirty, 0)::text, coalesce(t.bought, 0)::text,
    (coalesce(t.good, 0) + coalesce(t.bought, 0) + case when s.include_dirty then coalesce(t.dirty, 0) else 0 end)::text
  from public.egg_grades g
  cross join public.egg_stock_settings s
  cross join (values ('available'), ('cold')) stock_location(name)
  left join totals t on t.grade_id = g.id and t.location = stock_location.name
  where s.singleton
  order by stock_location.name, g.name;
end;
$$;

-- A receipt and a movement update the same grade row before changing its stock.
-- The update also forces a retry for a stale transaction using snapshot isolation.
create function farm_private.serialize_egg_receipt()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.egg_grades set name = name where id = new.grade_id;
  return new;
end;
$$;
revoke all on function farm_private.serialize_egg_receipt() from public, anon, authenticated;
create trigger egg_collection_serialize before insert on public.egg_collections
for each row execute function farm_private.serialize_egg_receipt();
create trigger egg_purchase_serialize before insert on public.egg_purchases
for each row execute function farm_private.serialize_egg_receipt();

create function farm_private.record_egg_storage_movement(
  p_grade_id uuid, p_moved_on date, p_direction text, p_egg_count integer,
  p_dirty_only boolean, p_submission_id uuid, p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  movement uuid;
  previous public.egg_storage_movements;
  include_dirty boolean;
  lot record;
  remaining integer := p_egg_count;
  allocated integer;
  farm_eggs integer := 0;
  dirty_eggs integer := 0;
begin
  if actor is null or not public.has_permission('eggs.stock.move') then
    raise exception using errcode = '42501', message = 'Egg stock movement permission is required.';
  end if;
  if p_grade_id is null or p_moved_on is null or p_moved_on not between date '0001-01-01' and date '9999-12-31'
    or p_direction is null or p_direction not in ('store', 'recover')
    or p_egg_count is null or p_egg_count <= 0 or p_dirty_only is null
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter a grade, movement direction, date and positive whole-egg quantity.';
  end if;

  -- Take the grade lock before any FK acquires a lock on its key.
  select s.include_dirty into strict include_dirty from public.egg_stock_settings s where s.singleton for share;
  update public.egg_grades set name = name where id = p_grade_id;
  if not found then
    raise exception using errcode = 'P0404', message = 'Egg grade not found.';
  end if;

  insert into public.egg_storage_movements (grade_id, moved_on, direction, egg_count, dirty_only, created_by, submission_id)
  values (p_grade_id, p_moved_on, p_direction, p_egg_count, p_dirty_only, actor, p_submission_id)
  on conflict (created_by, submission_id) do nothing returning id into movement;
  if movement is null then
    select * into strict previous from public.egg_storage_movements where created_by = actor and submission_id = p_submission_id;
    if row(previous.grade_id, previous.moved_on, previous.direction, previous.egg_count, previous.dirty_only)
      is distinct from row(p_grade_id, p_moved_on, p_direction, p_egg_count, p_dirty_only) then
      raise exception using errcode = 'P0409', message = 'Submission already exists with different movement details.';
    end if;
    return previous.id;
  end if;

  for lot in
    select b.receipt_id, b.purchased, b.dirty, source.quantity
    from farm_private.egg_lot_balances b
    cross join lateral (values (case p_direction when 'store' then b.available_eggs else b.cold_eggs end)) source(quantity)
    where b.grade_id = p_grade_id and source.quantity > 0
      and case when p_dirty_only then b.dirty else include_dirty or not b.dirty end
    order by b.received_on, b.receipt_id, b.purchased, b.dirty
  loop
    allocated := least(remaining, lot.quantity);
    insert into farm_private.egg_storage_allocations (movement_id, collection_id, purchase_id, dirty, cold_delta)
    values (movement, case when not lot.purchased then lot.receipt_id end,
      case when lot.purchased then lot.receipt_id end, lot.dirty,
      case when p_direction = 'store' then allocated else -allocated end);
    if not lot.purchased then farm_eggs := farm_eggs + allocated; end if;
    if lot.dirty then dirty_eggs := dirty_eggs + allocated; end if;
    remaining := remaining - allocated;
    exit when remaining = 0;
  end loop;

  if remaining > 0 then
    raise exception using errcode = 'P0409', message = format('Only %s eligible eggs of this grade are in %s.',
      p_egg_count - remaining, case when p_direction = 'store' then 'available stock' else 'cold storage' end);
  end if;

  update public.egg_storage_movements set farm_count = farm_eggs, dirty_count = dirty_eggs where id = movement;
  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'egg.storage.moved', 'egg_storage_movement', movement::text, p_request_id,
    jsonb_build_object('gradeId', p_grade_id, 'movedOn', p_moved_on, 'direction', p_direction,
      'eggCount', p_egg_count, 'farmCount', farm_eggs, 'dirtyCount', dirty_eggs));
  return movement;
end;
$$;

create function public.get_egg_storage_stock()
returns table (
  grade_id uuid, grade_name text, location text, farm_good_count text,
  farm_dirty_count text, purchased_count text, stock_count text
)
language sql stable security invoker set search_path = ''
as $$ select * from farm_private.get_egg_storage_stock(); $$;

create function public.record_egg_storage_movement(
  p_grade_id uuid, p_moved_on date, p_direction text, p_egg_count integer,
  p_dirty_only boolean, p_submission_id uuid, p_request_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_egg_storage_movement(p_grade_id, p_moved_on, p_direction, p_egg_count,
  p_dirty_only, p_submission_id, p_request_id);

revoke all on function farm_private.get_egg_storage_stock(), public.get_egg_storage_stock(),
  farm_private.record_egg_storage_movement(uuid, date, text, integer, boolean, uuid, uuid),
  public.record_egg_storage_movement(uuid, date, text, integer, boolean, uuid, uuid)
from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.get_egg_storage_stock(), public.get_egg_storage_stock(),
  farm_private.record_egg_storage_movement(uuid, date, text, integer, boolean, uuid, uuid),
  public.record_egg_storage_movement(uuid, date, text, integer, boolean, uuid, uuid) to authenticated;
