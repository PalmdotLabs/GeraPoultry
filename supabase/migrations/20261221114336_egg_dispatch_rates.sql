-- Existing single-rate sales retain their original quantities and rate.
-- A multi-rate sale has no single rate to suggest on a subsequent sale.
alter table public.egg_sales
  add column dispatch_rates jsonb,
  alter column unit_price drop not null,
  add constraint egg_sale_has_rates check (unit_price is not null or dispatch_rates is not null);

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
  e.plastic_tray_count, e.paper_tray_count, e.dispatch_rates
from public.egg_sales e join public.customer_sales s on s.id=e.sale_id
join public.customers c on c.id=s.customer_id join public.egg_grades g on g.id=e.grade_id;

create function farm_private.record_egg_dispatch(
  p_customer_id uuid,p_grade_id uuid,p_sold_on date,p_due_on date,p_terms text,p_egg_count integer,
  p_rates jsonb,p_plastic_tray_count integer,p_paper_tray_count integer,p_submission_id uuid,p_request_id uuid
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
  rates jsonb;
  part record;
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
    or jsonb_typeof(p_rates) is distinct from 'object'
    or p_plastic_tray_count is null or p_plastic_tray_count < 0
    or p_paper_tray_count is null or p_paper_tray_count < 0
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode='22023',message='Enter a customer, grade, quantity, price, tray counts and payment terms with a due date.';
  end if;
  if p_plastic_tray_count::bigint + p_paper_tray_count <> p_egg_count / 30 then
    raise exception using errcode='22023', message='Assign every full tray to plastic or paper.';
  end if;
  rates := '{}'::jsonb;
  total := 0;
  for part in select * from (values
    ('plastic',p_plastic_tray_count*30),('paper',p_paper_tray_count*30),('loose',p_egg_count%30)
  ) parts(label,eggs) where eggs>0 loop
    if jsonb_typeof(p_rates->part.label) is distinct from 'string' or length(p_rates->>part.label)>40
       or (p_rates->>part.label) !~ '^[0-9]+([.][0-9]+)?$' then
      raise exception using errcode='22023',message='Enter each applicable per-egg price.';
    end if;
    price := (p_rates->>part.label)::numeric;
    if price <= 0 then raise exception using errcode='22023',message='Prices must be positive.'; end if;
    rates := rates || jsonb_build_object(part.label,trim_scale(price)::text);
    total := total + price * part.eggs;
  end loop;
  if p_rates - array(select jsonb_object_keys(rates)) <> '{}'::jsonb then
    raise exception using errcode='22023',message='Remove prices for unused packaging.';
  end if;
  total := round(total,2);
  if (select count(distinct value) from jsonb_each_text(rates)) > 1 then price := null; end if;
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
      prior_egg.egg_count,prior_egg.dispatch_rates,prior_egg.plastic_tray_count,prior_egg.paper_tray_count)
      is distinct from row(p_customer_id,p_sold_on,p_due_on,terms,p_grade_id,p_egg_count,rates,p_plastic_tray_count,p_paper_tray_count) then
      raise exception using errcode='P0409',message='Submission already exists with different sale details.';
    end if;
    return prior.id;
  end if;
  insert into public.egg_sales(sale_id,grade_id,egg_count,unit_price,dispatch_rates,plastic_tray_count,paper_tray_count)
  values(sale,p_grade_id,p_egg_count,price,rates,p_plastic_tray_count,p_paper_tray_count);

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
      'totalAmount',total,'rates',rates,'plasticTrayCount',p_plastic_tray_count,'paperTrayCount',p_paper_tray_count));
  return sale;
end;
$$;

create function public.record_egg_dispatch(
  p_customer_id uuid,p_grade_id uuid,p_sold_on date,p_due_on date,p_terms text,p_egg_count integer,
  p_rates jsonb,p_plastic_tray_count integer,p_paper_tray_count integer,p_submission_id uuid,p_request_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_egg_dispatch(
  p_customer_id,p_grade_id,p_sold_on,p_due_on,p_terms,p_egg_count,
  p_rates,p_plastic_tray_count,p_paper_tray_count,p_submission_id,p_request_id
);

revoke all on function
  farm_private.record_egg_dispatch(uuid,uuid,date,date,text,integer,jsonb,integer,integer,uuid,uuid),
  public.record_egg_dispatch(uuid,uuid,date,date,text,integer,jsonb,integer,integer,uuid,uuid)
from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function
  farm_private.record_egg_dispatch(uuid,uuid,date,date,text,integer,jsonb,integer,integer,uuid,uuid),
  public.record_egg_dispatch(uuid,uuid,date,date,text,integer,jsonb,integer,integer,uuid,uuid)
to authenticated;

create or replace function farm_private.review_posting(p_kind text,p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  perform farm_private.require_correction_admin();
  with items as (select *,kind=p_kind and id=p_id as root from farm_private.reversal_set(p_kind,p_id))
  select jsonb_build_object('token',encode(sha256(convert_to(jsonb_agg(i order by kind,id)::text,'UTF8')),'hex'),
    'entries',jsonb_agg(jsonb_build_object('kind',kind,'id',id,'booked',booked,'label',label,
      'layingCounts',jsonb_array_length(snapshot->'counts')) order by root desc,kind,id),
    'fields',(select coalesce(jsonb_object_agg(k,coalesce(snapshot->>('corrected_'||k),snapshot->>k,'')),'{}')
      from items cross join lateral unnest(editable) k where root))
    into result from items i having bool_or(root);
  if result is null then raise exception using errcode='P0404',message='Posting no longer available.'; end if;
  if p_kind='customer_sales' and exists(select from public.egg_sales where sale_id=p_id and dispatch_rates is not null) then
    result := jsonb_set(result,'{fields}',((result->'fields') - 'unit_price') ||
      (select jsonb_build_object('plastic_price',coalesce(dispatch_rates->>'plastic',''),
              'paper_price',coalesce(dispatch_rates->>'paper',''),'loose_price',coalesce(dispatch_rates->>'loose',''))
       from public.egg_sales where sale_id=p_id));
  end if;
  return result;
end;
$$;


-- Preserve the existing repost paths for older records and all other ledgers.
alter function farm_private.repost(text,jsonb,uuid) rename to repost_legacy;
create function farm_private.repost(k text,r jsonb,request uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
begin
  if k='customer_sales' and jsonb_typeof(r->'dispatch_rates')='object' then
    return public.record_egg_dispatch((r->>'customer_id')::uuid,(r->>'grade_id')::uuid,(r->>'sold_on')::date,
      (r->>'due_on')::date,r->>'payment_terms',(r->>'egg_count')::int,
      jsonb_strip_nulls(jsonb_build_object('plastic',nullif(r->>'plastic_price',''),
        'paper',nullif(r->>'paper_price',''),'loose',nullif(r->>'loose_price',''))),
      (r->>'plastic_tray_count')::int,(r->>'paper_tray_count')::int,gen_random_uuid(),request);
  end if;
  return farm_private.repost_legacy(k,r,request);
end;
$$;
revoke all on function farm_private.repost(text,jsonb,uuid) from public,anon,authenticated,service_role;
