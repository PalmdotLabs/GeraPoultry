create function farm_private.get_feed_return_availability(p_formula_id uuid, p_shed_id uuid)
returns text
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_permission('feed.distribution.create') then
    raise exception using errcode = '42501', message = 'Feed movement permission is required.';
  end if;

  if not exists (select 1 from public.feed_formulas where id = p_formula_id)
     or not exists (select 1 from public.sheds where id = p_shed_id) then
    raise exception using errcode = 'P0404', message = 'Feed formula or shed not found.';
  end if;

  return coalesce((
    select trim_scale(b.transferred_kg - b.returned_kg)::text
    from farm_private.feed_shed_balances b
    where b.formula_id = p_formula_id and b.shed_id = p_shed_id
  ), '0');
end;
$$;

create function public.get_feed_return_availability(p_formula_id uuid, p_shed_id uuid)
returns text
language sql stable security invoker set search_path = ''
return farm_private.get_feed_return_availability(p_formula_id, p_shed_id);

revoke all on function farm_private.get_feed_return_availability(uuid, uuid),
  public.get_feed_return_availability(uuid, uuid)
  from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.get_feed_return_availability(uuid, uuid),
  public.get_feed_return_availability(uuid, uuid) to authenticated;
