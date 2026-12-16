-- Read-only ingredient estimate. Match record_feed_batch's cumulative weights
-- and remaining-value allocation without reserving or modifying any stock.
create function farm_private.estimate_feed_cost(p_version uuid, p_kg text)
returns table (total_cost text, cost_per_kg text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  target numeric;
begin
  if auth.uid() is null or not coalesce(
    public.has_permission('admin.access') and public.has_permission('purchases.read')
    and public.has_permission('feed.production.read')
    and public.has_permission('feed.production.create'), false)
    or p_kg is null or char_length(p_kg) > 40
    or p_kg !~ '^[0-9]+([.][0-9]+)?$' or p_kg !~ '[1-9]' then
    return;
  end if;
  target := p_kg::numeric;
  return query
    with boundaries as (
      select r."ingredientId" as id,
        round(round(target * sum(r."quantityKg"::numeric) over (order by r."ingredientId"), 160) / v.basis_kg, 96) as boundary
      from public.feed_formula_versions v
      cross join lateral jsonb_to_recordset(v.composition) as r("ingredientId" uuid, "quantityKg" text)
      where v.id = p_version
    ), parts as (
      select id, boundary - lag(boundary, 1, 0::numeric) over (order by id) as needed
      from boundaries
    ), estimate as (
      select sum(case when needed = b.quantity then b.value
        else least(b.value, round(round(b.value * needed, 240) / nullif(b.quantity, 0), 120))
        end) as cost
      from parts cross join lateral farm_private.ingredient_balance(parts.id) b
      having bool_and(needed > 0 and needed <= b.quantity)
    )
    select round(cost, 2)::text, round(round(cost, 160) / target, 2)::text from estimate;
end;
$$;
revoke all on function farm_private.estimate_feed_cost(uuid,text) from public, anon, authenticated;
grant execute on function farm_private.estimate_feed_cost(uuid,text) to authenticated;

create function public.estimate_feed_cost(p_version uuid, p_kg text)
returns table (total_cost text, cost_per_kg text)
language sql stable security invoker set search_path = ''
as $$
  select * from farm_private.estimate_feed_cost(p_version, p_kg);
$$;
revoke all on function public.estimate_feed_cost(uuid,text) from public, anon, authenticated;
grant execute on function public.estimate_feed_cost(uuid,text) to authenticated;
