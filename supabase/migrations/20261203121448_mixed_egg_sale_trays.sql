alter table public.egg_sales
  add column plastic_tray_count integer not null default 0 check (plastic_tray_count >= 0),
  add column paper_tray_count integer not null default 0 check (paper_tray_count >= 0);

update public.egg_sales
set plastic_tray_count = case when tray_type = 'plastic' then tray_count else 0 end,
    paper_tray_count = case when tray_type = 'paper' then tray_count else 0 end
where tray_count > 0;

-- Keep the older history projection available to single-type readers.
create or replace view public.egg_sale_history with (security_invoker = true) as
select s.id, c.name as customer_name, g.name as grade_name, s.sold_on, s.due_on, s.payment_terms,
  e.egg_count, trim_scale(e.unit_price)::text as unit_price, s.total_amount::text as total_amount,
  case
    when e.paper_tray_count = 0 then 'plastic'
    when e.plastic_tray_count = 0 then 'paper'
    else 'mixed'
  end as tray_type,
  case
    when e.paper_tray_count = 0 then e.plastic_tray_count
    when e.plastic_tray_count = 0 then e.paper_tray_count
  end as tray_count,
  e.plastic_tray_count, e.paper_tray_count
from public.egg_sales e join public.customer_sales s on s.id=e.sale_id
join public.customers c on c.id=s.customer_id join public.egg_grades g on g.id=e.grade_id;

create or replace view farm_private.plastic_tray_totals with (security_invoker = true) as
with issues as (
  select s.customer_id,sum(e.plastic_tray_count) as quantity
  from public.egg_sales e join public.customer_sales s on s.id=e.sale_id
  where e.plastic_tray_count>0 group by s.customer_id
), returns as (
  select t.customer_id,sum(t.quantity) filter (where t.kind='good') as good,
    sum(t.quantity) filter (where t.kind='damaged') as damaged,
    sum(t.quantity) filter (where t.kind='adjustment') as adjustments
  from public.plastic_tray_activity t group by t.customer_id
)
select c.id,c.name,coalesce(i.quantity,0) as issued,coalesce(r.good,0) as good,
  coalesce(r.damaged,0) as damaged,coalesce(r.adjustments,0) as adjustments,
  coalesce(i.quantity,0)-coalesce(r.good,0)-coalesce(r.damaged,0)-coalesce(r.adjustments,0) as outstanding
from public.customers c left join issues i on i.customer_id=c.id left join returns r on r.customer_id=c.id;

create or replace function farm_private.get_paper_tray_dispatches()
returns table (sale_id uuid,customer_name text,sold_on date,quantity integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_permission('trays.read') then
    raise exception using errcode='42501',message='Tray read permission is required.';
  end if;
  return query select s.id,c.name,s.sold_on,e.paper_tray_count from public.egg_sales e
  join public.customer_sales s on s.id=e.sale_id join public.customers c on c.id=s.customer_id
  where e.paper_tray_count>0 order by s.sold_on desc,s.id limit 50;
end;
$$;

alter table public.egg_sales drop column tray_type, drop column tray_count;

create function farm_private.record_egg_sale_with_trays(
  p_customer_id uuid,p_grade_id uuid,p_sold_on date,p_due_on date,p_terms text,p_egg_count integer,
  p_unit_price text,p_plastic_tray_count integer,p_paper_tray_count integer,p_submission_id uuid,p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  terms text := btrim(p_terms);
  sale uuid;
  prior public.customer_sales;
  prior_egg public.egg_sales;
  price numeric;
  total numeric;
  remaining integer := p_egg_count;
  used integer;
  lot record;
begin
  if actor is null or not public.has_permission('eggs.sales.create') then
    raise exception using errcode='42501',message='Egg sale permission is required.';
  end if;
  if p_customer_id is null or p_grade_id is null or p_sold_on is null or p_due_on is null
    or p_sold_on not between date '0001-01-01' and date '9999-12-31' or p_due_on not between p_sold_on and date '9999-12-31'
    or terms is null or char_length(terms) not between 1 and 120 or terms ~ '^[[:space:]]|[[:space:]]$'
    or p_egg_count is null or p_egg_count <= 0
    or p_unit_price is null or char_length(p_unit_price)>40 or p_unit_price !~ '^[0-9]+([.][0-9]+)?$'
    or p_plastic_tray_count is null or p_plastic_tray_count < 0
    or p_paper_tray_count is null or p_paper_tray_count < 0
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode='22023',message='Enter a customer, grade, quantity, price, tray counts and payment terms with a due date.';
  end if;
  price := p_unit_price::numeric;
  total := round(price*p_egg_count,2);
  if total <= 0 then raise exception using errcode='22023',message='The sale total must be at least ₹0.01.'; end if;

  update public.egg_grades set name=name where id=p_grade_id;
  if not found then raise exception using errcode='P0404',message='Egg grade not found.'; end if;
  update public.customers set name=name where id=p_customer_id;
  if not found then raise exception using errcode='P0404',message='Customer not found.'; end if;

  insert into public.customer_sales(customer_id,sold_on,due_on,payment_terms,total_amount,created_by,submission_id)
  values(p_customer_id,p_sold_on,p_due_on,terms,total,actor,p_submission_id)
  on conflict (created_by,submission_id) do nothing returning id into sale;
  if sale is null then
    select * into strict prior from public.customer_sales where created_by=actor and submission_id=p_submission_id;
    select * into prior_egg from public.egg_sales where sale_id=prior.id;
    if row(prior.customer_id,prior.sold_on,prior.due_on,prior.payment_terms,prior_egg.grade_id,
      prior_egg.egg_count,prior_egg.unit_price,prior_egg.plastic_tray_count,prior_egg.paper_tray_count)
      is distinct from row(p_customer_id,p_sold_on,p_due_on,terms,p_grade_id,p_egg_count,price,p_plastic_tray_count,p_paper_tray_count) then
      raise exception using errcode='P0409',message='Submission already exists with different sale details.';
    end if;
    return prior.id;
  end if;
  insert into public.egg_sales(sale_id,grade_id,egg_count,unit_price,plastic_tray_count,paper_tray_count)
  values(sale,p_grade_id,p_egg_count,price,p_plastic_tray_count,p_paper_tray_count);

  for lot in select b.* from farm_private.egg_lot_balances b
    where b.grade_id=p_grade_id and not b.dirty and b.available_eggs>0
    order by b.received_on,b.receipt_id,b.purchased
  loop
    used := least(remaining,lot.available_eggs);
    insert into farm_private.egg_sale_allocations(sale_id,collection_id,purchase_id,egg_count)
    values(sale,case when not lot.purchased then lot.receipt_id end,case when lot.purchased then lot.receipt_id end,used);
    remaining := remaining-used;
    exit when remaining=0;
  end loop;
  if remaining>0 then
    raise exception using errcode='P0409',message=format('Only %s sellable eggs of this grade are available.',p_egg_count-remaining);
  end if;

  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
  values(actor,'egg.sale.recorded','customer_sale',sale::text,p_request_id,
    jsonb_build_object('customerId',p_customer_id,'gradeId',p_grade_id,'eggCount',p_egg_count,
      'totalAmount',total,'plasticTrayCount',p_plastic_tray_count,'paperTrayCount',p_paper_tray_count));
  return sale;
end;
$$;

create function public.record_egg_sale_with_trays(
  p_customer_id uuid,p_grade_id uuid,p_sold_on date,p_due_on date,p_terms text,p_egg_count integer,
  p_unit_price text,p_plastic_tray_count integer,p_paper_tray_count integer,p_submission_id uuid,p_request_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_egg_sale_with_trays(
  p_customer_id,p_grade_id,p_sold_on,p_due_on,p_terms,p_egg_count,
  p_unit_price,p_plastic_tray_count,p_paper_tray_count,p_submission_id,p_request_id
);

revoke all on function
  farm_private.record_egg_sale_with_trays(uuid,uuid,date,date,text,integer,text,integer,integer,uuid,uuid),
  public.record_egg_sale_with_trays(uuid,uuid,date,date,text,integer,text,integer,integer,uuid,uuid)
from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function
  farm_private.record_egg_sale_with_trays(uuid,uuid,date,date,text,integer,text,integer,integer,uuid,uuid),
  public.record_egg_sale_with_trays(uuid,uuid,date,date,text,integer,text,integer,integer,uuid,uuid)
to authenticated;

create or replace function farm_private.record_egg_sale(
  p_customer_id uuid,p_grade_id uuid,p_sold_on date,p_due_on date,p_terms text,p_egg_count integer,
  p_unit_price text,p_tray_type text,p_tray_count integer,p_submission_id uuid,p_request_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_egg_sale_with_trays(
  p_customer_id,p_grade_id,p_sold_on,p_due_on,p_terms,p_egg_count,p_unit_price,
  case p_tray_type when 'plastic' then p_tray_count when 'paper' then 0 end,
  case p_tray_type when 'paper' then p_tray_count when 'plastic' then 0 end,
  p_submission_id,p_request_id
);
