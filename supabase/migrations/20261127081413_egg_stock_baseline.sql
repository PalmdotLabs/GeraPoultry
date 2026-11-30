insert into public.permissions (code, name, description)
values ('eggs.stock.read', 'Read egg stock', 'View egg stock totals by grade and source.');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'admin' and r.is_system and p.code = 'eggs.stock.read';

create table public.egg_stock_settings (
  singleton boolean primary key default true check (singleton),
  include_dirty boolean not null default true
);
insert into public.egg_stock_settings default values;
alter table public.egg_stock_settings enable row level security;
revoke all on public.egg_stock_settings from public, anon, authenticated;
grant select on public.egg_stock_settings to authenticated;
create policy egg_stock_settings_read on public.egg_stock_settings for select to authenticated
using ((select public.has_permission('eggs.stock.read')));

create table public.egg_purchases (
  id uuid primary key default gen_random_uuid(),
  grade_id uuid not null references public.egg_grades (id),
  source_name text not null check (char_length(source_name) between 1 and 120 and source_name !~ '^[[:space:]]|[[:space:]]$'),
  purchased_on date not null check (purchased_on between date '0001-01-01' and date '9999-12-31'),
  egg_count integer not null check (egg_count > 0),
  purchase_cost numeric not null check (purchase_cost >= 0 and purchase_cost < 'Infinity'::numeric),
  created_by uuid not null references public.profiles (id),
  submission_id uuid not null,
  unique (created_by, submission_id)
);
create index egg_purchases_grade_idx on public.egg_purchases (grade_id);
create index egg_purchases_date_idx on public.egg_purchases (purchased_on desc, id);
alter table public.egg_purchases enable row level security;
revoke all on public.egg_purchases from public, anon, authenticated;
grant select (id, grade_id, source_name, purchased_on, egg_count, purchase_cost)
  on public.egg_purchases to authenticated;
create policy egg_purchases_read on public.egg_purchases for select to authenticated
using ((select public.has_permission('purchases.read')));

create view public.egg_purchase_history with (security_invoker = true) as
select id, grade_id, source_name, purchased_on, egg_count, purchase_cost::text as purchase_cost
from public.egg_purchases;

revoke all on public.egg_purchase_history from public, anon, authenticated;
grant select on public.egg_purchase_history to authenticated;

create function farm_private.set_egg_stock_inclusion(p_include_dirty boolean, p_request_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  prior boolean;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p where p.id = auth.uid()
      and public.is_active_authoritative_admin(p.id, p.is_active)
  ) then
    raise exception using errcode = '42501', message = 'System administrator access is required.';
  end if;
  if p_include_dirty is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Select a dirty egg inclusion setting.';
  end if;
  select include_dirty into strict prior from public.egg_stock_settings where singleton for no key update;
  if prior is distinct from p_include_dirty then
    update public.egg_stock_settings set include_dirty = p_include_dirty where singleton;
    insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
    values (auth.uid(), 'egg.stock.inclusion.configured', 'egg_stock_settings', 'dirty_eggs', p_request_id,
      jsonb_build_object('previousIncludeDirty', prior, 'includeDirty', p_include_dirty));
  end if;
  return p_include_dirty;
end;
$$;

create function farm_private.record_egg_purchase(
  p_grade_id uuid, p_source_name text, p_purchased_on date, p_egg_count integer,
  p_purchase_cost text, p_submission_id uuid, p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  source_label text := btrim(p_source_name);
  cost numeric;
  entry public.egg_purchases;
  entry_id uuid;
begin
  if actor is null or not public.has_permission('purchases.create') then
    raise exception using errcode = '42501', message = 'Purchase recording permission is required.';
  end if;
  if p_grade_id is null or source_label is null or char_length(source_label) not between 1 and 120
    or source_label ~ '^[[:space:]]|[[:space:]]$'
    or p_purchased_on is null or p_purchased_on not between date '0001-01-01' and date '9999-12-31'
    or p_egg_count is null or p_egg_count <= 0
    or p_purchase_cost is null or char_length(p_purchase_cost) > 40 or p_purchase_cost !~ '^[0-9]+([.][0-9]+)?$'
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter an egg grade, source, purchase date, count and cost.';
  end if;
  cost := p_purchase_cost::numeric;
  insert into public.egg_purchases
    (grade_id, source_name, purchased_on, egg_count, purchase_cost, created_by, submission_id)
  values (p_grade_id, source_label, p_purchased_on, p_egg_count, cost, actor, p_submission_id)
  on conflict (created_by, submission_id) do nothing returning id into entry_id;
  if entry_id is null then
    select * into strict entry from public.egg_purchases
    where created_by = actor and submission_id = p_submission_id;
    if row(entry.grade_id, entry.source_name, entry.purchased_on, entry.egg_count, entry.purchase_cost)
      is distinct from row(p_grade_id, source_label, p_purchased_on, p_egg_count, cost) then
      raise exception using errcode = 'P0409', message = 'Submission already exists with different egg purchase details.';
    end if;
    return entry.id;
  end if;
  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'egg.purchase.recorded', 'egg_purchase', entry_id::text, p_request_id,
    jsonb_build_object('gradeId', p_grade_id, 'sourceName', source_label, 'purchasedOn', p_purchased_on,
      'eggCount', p_egg_count, 'purchaseCost', cost));
  return entry_id;
exception when foreign_key_violation then
  raise exception using errcode = 'P0404', message = 'Egg grade not found.';
end;
$$;

create function farm_private.get_egg_stock()
returns table(grade_id uuid, grade_name text, farm_good_count text, farm_dirty_count text, purchased_count text, stock_count text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_permission('eggs.stock.read') then
    raise exception using errcode = '42501', message = 'Egg stock read permission is required.';
  end if;
  return query
  with farm as (
    select c.grade_id, sum(c.good_egg_count) as good, sum(c.dirty_egg_count) as dirty
    from public.egg_collections c group by c.grade_id
  ), purchased as (
    select p.grade_id, sum(p.egg_count) as egg_count
    from public.egg_purchases p group by p.grade_id
  )
  select g.id, g.name, coalesce(f.good, 0)::text, coalesce(f.dirty, 0)::text, coalesce(p.egg_count, 0)::text,
    (coalesce(f.good, 0) + coalesce(p.egg_count, 0)
      + case when s.include_dirty then coalesce(f.dirty, 0) else 0 end)::text
  from public.egg_grades g
  cross join public.egg_stock_settings s
  left join farm f on f.grade_id = g.id
  left join purchased p on p.grade_id = g.id
  where s.singleton
  order by g.name;
end;
$$;

create function public.set_egg_stock_inclusion(p_include_dirty boolean, p_request_id uuid)
returns boolean language sql security invoker set search_path = ''
return farm_private.set_egg_stock_inclusion(p_include_dirty, p_request_id);

create function public.record_egg_purchase(
  p_grade_id uuid, p_source_name text, p_purchased_on date, p_egg_count integer,
  p_purchase_cost text, p_submission_id uuid, p_request_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_egg_purchase(
  p_grade_id, p_source_name, p_purchased_on, p_egg_count, p_purchase_cost, p_submission_id, p_request_id);

create function public.get_egg_stock()
returns table(grade_id uuid, grade_name text, farm_good_count text, farm_dirty_count text, purchased_count text, stock_count text)
language sql stable security invoker set search_path = ''
as $$ select * from farm_private.get_egg_stock(); $$;

revoke all on function farm_private.set_egg_stock_inclusion(boolean, uuid),
  public.set_egg_stock_inclusion(boolean, uuid),
  farm_private.record_egg_purchase(uuid, text, date, integer, text, uuid, uuid),
  public.record_egg_purchase(uuid, text, date, integer, text, uuid, uuid),
  farm_private.get_egg_stock(), public.get_egg_stock()
from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.set_egg_stock_inclusion(boolean, uuid),
  public.set_egg_stock_inclusion(boolean, uuid),
  farm_private.record_egg_purchase(uuid, text, date, integer, text, uuid, uuid),
  public.record_egg_purchase(uuid, text, date, integer, text, uuid, uuid),
  farm_private.get_egg_stock(), public.get_egg_stock() to authenticated;
