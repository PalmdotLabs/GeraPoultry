-- ALTER TABLE locks out writes to the legacy ledger for the rest of cutover.
alter table public.egg_storage_movements
  add column location_id uuid references public.cold_storage_locations (id);

do $$
declare
  verified_location uuid;
begin
  if exists (select 1 from public.egg_storage_movements) then
    select location_id into verified_location from farm_private.egg_storage_legacy_assignment;
    if verified_location is null then
      raise exception 'Verify and record the facility for existing egg storage movements before cutover.';
    end if;
    update public.egg_storage_movements set location_id = verified_location;
  end if;
end;
$$;

alter table public.egg_storage_movements alter column location_id set not null;
create index egg_storage_movements_location_idx on public.egg_storage_movements (location_id);
grant select (location_id) on public.egg_storage_movements to authenticated;
drop table farm_private.egg_storage_legacy_assignment;

create view farm_private.egg_facility_lot_balances with (security_invoker = true) as
select m.location_id, m.grade_id, coalesce(a.collection_id, a.purchase_id) as receipt_id,
  a.purchase_id is not null as purchased, a.dirty, sum(a.cold_delta) as quantity
from farm_private.egg_storage_allocations a
join public.egg_storage_movements m on m.id = a.movement_id
group by m.location_id, m.grade_id, coalesce(a.collection_id, a.purchase_id), a.purchase_id is not null, a.dirty
having sum(a.cold_delta) > 0;
revoke all on farm_private.egg_facility_lot_balances from public, anon, authenticated;

create function farm_private.get_egg_stock_by_location()
returns table (
  location_id uuid, grade_id uuid, grade_name text, farm_good_count text,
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
    select b.location_id, b.grade_id,
      coalesce(sum(b.quantity) filter (where not b.purchased and not b.dirty), 0) as good,
      coalesce(sum(b.quantity) filter (where b.dirty), 0) as dirty,
      coalesce(sum(b.quantity) filter (where b.purchased), 0) as bought
    from farm_private.egg_facility_lot_balances b
    group by b.location_id, b.grade_id
  )
  select t.location_id, g.id, g.name, t.good::text, t.dirty::text, t.bought::text,
    (t.good + t.bought + case when s.include_dirty then t.dirty else 0 end)::text
  from totals t join public.egg_grades g on g.id = t.grade_id
  cross join public.egg_stock_settings s where s.singleton
  union all
  select null::uuid, s.grade_id, s.grade_name, s.farm_good_count,
    s.farm_dirty_count, s.purchased_count, s.stock_count
  from farm_private.get_egg_storage_stock() s where s.location = 'available'
  order by 3, 2, 1;
end;
$$;

create function public.get_egg_stock_by_location()
returns table (
  location_id uuid, grade_id uuid, grade_name text, farm_good_count text,
  farm_dirty_count text, purchased_count text, stock_count text
)
language sql stable security invoker set search_path = ''
as $$ select * from farm_private.get_egg_stock_by_location(); $$;

-- Require a location from all callers after cutover.
drop function public.record_egg_storage_movement(uuid, date, text, integer, boolean, uuid, uuid);
drop function farm_private.record_egg_storage_movement(uuid, date, text, integer, boolean, uuid, uuid);

create function farm_private.record_egg_storage_movement(
  p_grade_id uuid, p_moved_on date, p_direction text, p_egg_count integer,
  p_dirty_only boolean, p_submission_id uuid, p_request_id uuid, p_location_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  movement uuid;
  previous public.egg_storage_movements;
  include_dirty boolean;
  lot record;
  location_active boolean;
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
    or p_submission_id is null or p_request_id is null or p_location_id is null then
    raise exception using errcode = '22023', message = 'Enter a location, grade, movement direction, date and positive whole-egg quantity.';
  end if;

  -- Take the grade lock before any FK acquires a lock on its key.
  select s.include_dirty into strict include_dirty from public.egg_stock_settings s where s.singleton for share;
  update public.egg_grades set name = name where id = p_grade_id;
  if not found then
    raise exception using errcode = 'P0404', message = 'Egg grade not found.';
  end if;

  -- Stabilize the facility status against concurrent deactivation until posting completes.
  select l.is_active into location_active from public.cold_storage_locations l where l.id = p_location_id for share;
  if not found then
    raise exception using errcode = 'P0404', message = 'Cold storage location not found.';
  end if;

  insert into public.egg_storage_movements (grade_id, moved_on, direction, egg_count, dirty_only, created_by, submission_id, location_id)
  values (p_grade_id, p_moved_on, p_direction, p_egg_count, p_dirty_only, actor, p_submission_id, p_location_id)
  on conflict (created_by, submission_id) do nothing returning id into movement;
  if movement is null then
    select * into strict previous from public.egg_storage_movements where created_by = actor and submission_id = p_submission_id;
    if row(previous.grade_id, previous.moved_on, previous.direction, previous.egg_count, previous.dirty_only, previous.location_id)
      is distinct from row(p_grade_id, p_moved_on, p_direction, p_egg_count, p_dirty_only, p_location_id) then
      raise exception using errcode = 'P0409', message = 'Submission already exists with different movement details.';
    end if;
    return previous.id;
  end if;

  if p_direction = 'store' and not location_active then
    raise exception using errcode = 'P0409', message = 'Choose an active cold storage destination.';
  end if;

  for lot in
    select b.receipt_id, b.purchased, b.dirty, source.quantity
    from farm_private.egg_lot_balances b
    left join farm_private.egg_facility_lot_balances f on p_direction = 'recover'
      and f.location_id = p_location_id and f.grade_id = b.grade_id and f.receipt_id = b.receipt_id
      and f.purchased = b.purchased and f.dirty = b.dirty
    cross join lateral (values (case p_direction when 'store' then b.available_eggs else f.quantity end)) source(quantity)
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
      'locationId', p_location_id, 'eggCount', p_egg_count, 'farmCount', farm_eggs, 'dirtyCount', dirty_eggs));
  return movement;
end;
$$;

create function public.record_egg_storage_movement(
  p_grade_id uuid, p_moved_on date, p_direction text, p_egg_count integer,
  p_dirty_only boolean, p_submission_id uuid, p_request_id uuid, p_location_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_egg_storage_movement(p_grade_id, p_moved_on, p_direction, p_egg_count,
  p_dirty_only, p_submission_id, p_request_id, p_location_id);

revoke all on function farm_private.get_egg_stock_by_location(), public.get_egg_stock_by_location(),
  farm_private.record_egg_storage_movement(uuid, date, text, integer, boolean, uuid, uuid, uuid),
  public.record_egg_storage_movement(uuid, date, text, integer, boolean, uuid, uuid, uuid)
from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.get_egg_stock_by_location(), public.get_egg_stock_by_location(),
  farm_private.record_egg_storage_movement(uuid, date, text, integer, boolean, uuid, uuid, uuid),
  public.record_egg_storage_movement(uuid, date, text, integer, boolean, uuid, uuid, uuid) to authenticated;
