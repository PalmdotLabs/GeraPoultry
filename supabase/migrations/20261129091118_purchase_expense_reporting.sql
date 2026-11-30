create policy egg_grades_purchase_report on public.egg_grades for select to authenticated
using ((select public.has_permission('purchases.read')));

-- Purchase readers need the linked batch label and count for a receipt.
create function farm_private.chick_purchase_batch(p_flock_id uuid)
returns table (batch_code text, birds_housed integer)
language sql stable security definer set search_path = '' rows 1
as $$
  select f.batch_code, f.birds_housed
  from public.flocks f join public.chick_purchases p on p.flock_id=f.id
  where f.id=p_flock_id and (select auth.uid()) is not null
    and (select public.has_permission('purchases.read'));
$$;
revoke all on function farm_private.chick_purchase_batch(uuid) from public,anon,authenticated;
grant execute on function farm_private.chick_purchase_batch(uuid) to authenticated;

create view public.spending_report_entries with (security_invoker = true) as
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
select e.id,'expense','expense:' || e.category_id::text,c.name,e.expense_date,c.name,null,null,e.amount::text,e.payment_method,e.remarks
from public.expenses e join public.expense_categories c on c.id=e.category_id;

revoke all on public.spending_report_entries from public,anon,authenticated;
grant select on public.spending_report_entries to authenticated;

create function public.get_spending_report(p_from date,p_to date,p_category text,p_offset integer)
returns table (entries jsonb, categories jsonb, total_amount text, entry_count text)
language sql stable security invoker set search_path = ''
as $$
  with matching as materialized (
    select e.* from public.spending_report_entries e
    where e.entry_date between p_from and p_to and (nullif(p_category,'') is null or e.category_key=p_category)
  ), page as (
    select * from matching order by entry_date desc,record_type,record_id
    limit 50 offset greatest(p_offset,0)
  ), subtotals as (
    select category_key,category_name,sum(amount::numeric)::text as amount,count(*)::text as entry_count
    from matching group by category_key,category_name
  )
  select
    (select coalesce(jsonb_agg(to_jsonb(p) order by p.entry_date desc,p.record_type,p.record_id),'[]'::jsonb) from page p),
    (select coalesce(jsonb_agg(to_jsonb(s) order by s.category_name,s.category_key),'[]'::jsonb) from subtotals s),
    coalesce(sum(m.amount::numeric),0)::text,
    count(*)::text
  from matching m;
$$;
revoke all on function public.get_spending_report(date,date,text,integer) from public,anon,authenticated;
grant execute on function public.get_spending_report(date,date,text,integer) to authenticated;
