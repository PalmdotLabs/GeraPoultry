create table public.cold_storage_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120 and name !~ '^[[:space:]]|[[:space:]]$'),
  is_active boolean not null default true
);
create unique index cold_storage_locations_name_unique on public.cold_storage_locations (lower(name));
alter table public.cold_storage_locations enable row level security;
revoke all on public.cold_storage_locations from public, anon, authenticated;
grant select, insert (name), update (name, is_active) on public.cold_storage_locations to authenticated;

create policy cold_storage_locations_read on public.cold_storage_locations for select to authenticated
using (
  (select public.has_permission('eggs.stock.read'))
  or (select public.has_permission('eggs.stock.move'))
  or (select exists (
    select 1 from public.profiles p where p.id = (select auth.uid())
      and public.is_active_authoritative_admin(p.id, p.is_active)
  ))
);

create policy cold_storage_locations_create on public.cold_storage_locations for insert to authenticated
with check ((select exists (
  select 1 from public.profiles p where p.id = (select auth.uid())
    and public.is_active_authoritative_admin(p.id, p.is_active)
)));
create policy cold_storage_locations_update on public.cold_storage_locations for update to authenticated
using ((select exists (
  select 1 from public.profiles p where p.id = (select auth.uid())
    and public.is_active_authoritative_admin(p.id, p.is_active)
)))
with check ((select exists (
  select 1 from public.profiles p where p.id = (select auth.uid())
    and public.is_active_authoritative_admin(p.id, p.is_active)
)));

create function farm_private.audit_cold_storage_location()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new is not distinct from old then
    return new;
  end if;
  insert into public.audit_events (actor_id, action, target_type, target_id, metadata)
  values (auth.uid(), 'egg.storage.location.' || lower(tg_op), 'cold_storage_location', new.id::text,
    jsonb_build_object('name', new.name, 'isActive', new.is_active));
  return new;
end;
$$;
revoke all on function farm_private.audit_cold_storage_location()
  from public, anon, authenticated, service_role, supabase_auth_admin;
create trigger cold_storage_locations_audit after insert or update on public.cold_storage_locations
for each row execute function farm_private.audit_cold_storage_location();

create table farm_private.egg_storage_legacy_assignment (
  singleton boolean primary key default true check (singleton),
  location_id uuid not null references public.cold_storage_locations (id)
);
revoke all on farm_private.egg_storage_legacy_assignment from public, anon, authenticated, service_role, supabase_auth_admin;
