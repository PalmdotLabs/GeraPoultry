-- The purchase itself is the brokerage charge. Its purchase_cost is the
-- inventory value, so feed estimates, production and spending count it once.
insert into public.permissions(code,name,description) values
 ('brokers.manage','Manage brokers','Create and rename brokers.'),
 ('brokers.read','Read broker ledgers','Review broker balances, payments and statements.'),
 ('brokers.pay','Pay brokers','Record broker payments and advances with ledger access.');
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.is_system and r.code='admin' and p.code in ('brokers.manage','brokers.read','brokers.pay');

create table public.brokers (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(name) between 1 and 120 and name=btrim(name))
);
create unique index broker_names on public.brokers(lower(name));
alter table public.brokers enable row level security;
revoke all on public.brokers from public,anon,authenticated;
grant select on public.brokers to authenticated;
create policy broker_directory on public.brokers for select to authenticated using
 ((select public.has_permission('brokers.manage') or public.has_permission('brokers.read')
 or public.has_permission('purchases.create') or public.has_permission('purchases.read')));

alter table public.ingredient_purchases
 add column broker_id uuid references public.brokers,
 add column material_rate numeric,
 add column brokerage_method text check (brokerage_method in ('fixed','kg','quintal','percent')),
 add column brokerage_value numeric,
 add column brokerage numeric not null default 0 check(brokerage>=0 and brokerage<=purchase_cost),
 add constraint brokerage_details check (num_nonnulls(broker_id,brokerage_method,brokerage_value) in (0,3));
create index purchase_broker_date on public.ingredient_purchases(broker_id,purchased_on,id) where broker_id is not null;
grant select(broker_id,material_rate,brokerage_method,brokerage_value,brokerage) on public.ingredient_purchases to authenticated;
alter table public.customer_payments add column remarks text check(length(remarks)<=500);
grant select(remarks) on public.customer_payments to authenticated;

create table farm_private.broker_payments (
 id uuid primary key default gen_random_uuid(),
 broker_id uuid not null references public.brokers,
 paid_on date not null check(paid_on between date '0001-01-01' and date '9999-12-31'),
 amount numeric not null check(amount>0 and amount<'Infinity'::numeric),
 remarks text check(length(remarks)<=500),
 created_by uuid not null references public.profiles,
 submission_id uuid not null, unique(created_by,submission_id)
);
create index broker_payment_date on farm_private.broker_payments(broker_id,paid_on,id);
alter table farm_private.broker_payments enable row level security;
revoke all on farm_private.broker_payments from public,anon,authenticated,service_role;
create trigger prevent_replay after insert on farm_private.broker_payments for each row
 execute function farm_private.reject_reversed_submission();

create or replace view public.customer_payment_history with (security_invoker=true) as
select p.id,p.sale_id,c.name as customer_name,p.paid_on,p.amount::text as amount,p.remarks
from public.customer_payments p join public.customer_sales s on s.id=p.sale_id
join public.customers c on c.id=s.customer_id;

create or replace view public.ingredient_purchase_history with (security_invoker=true) as
select p.id,p.purchased_on,i.name as ingredient,s.name as supplier,
 p.quantity_kg::text as quantity_kg,p.purchase_cost::text as purchase_cost,
 (p.purchase_cost-p.brokerage)::text as material_cost,b.name as broker,p.brokerage::text as brokerage,
 p.brokerage_method,p.brokerage_value::text as brokerage_value,p.material_rate::text as material_rate
from public.ingredient_purchases p join public.feed_ingredients i on i.id=p.ingredient_id
join public.suppliers s on s.id=p.supplier_id left join public.brokers b on b.id=p.broker_id;

create function farm_private.save_broker(p_id uuid,p_name text,p_request uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; previous text;
begin
 if auth.uid() is null or not public.has_permission('brokers.manage') then
   raise exception using errcode='42501',message='Broker management permission required.';
 end if;
 if p_request is null or coalesce(length(btrim(p_name)),0) not between 1 and 120 then
   raise exception using errcode='22023',message='Enter a broker name.';
 end if;
 if p_id is null then
   insert into public.brokers(name) values(btrim(p_name)) on conflict(lower(name)) do nothing returning id into result;
   if result is null then return (select id from public.brokers where lower(name)=lower(btrim(p_name))); end if;
 else
   select name into previous from public.brokers where id=p_id for update;
   if not found then raise exception using errcode='P0404',message='Broker not found.'; end if;
   if previous=btrim(p_name) then return p_id; end if;
   update public.brokers set name=btrim(p_name) where id=p_id returning id into result;
 end if;
 insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
 values(auth.uid(),'broker.saved','broker',result::text,p_request,jsonb_build_object('name',btrim(p_name),'previous',previous));
 return result;
exception when unique_violation then raise exception using errcode='P0409',message='That broker name already exists.';
end;
$$;

create view farm_private.broker_entries with (security_invoker=true) as
select p.broker_id,p.id,p.purchased_on as day,p.brokerage as delta,
 concat(i.name,' · ',p.quantity_kg,' kg · ',s.name) as detail,null::text as remarks,false as payment
from public.ingredient_purchases p join public.feed_ingredients i on i.id=p.ingredient_id
join public.suppliers s on s.id=p.supplier_id where p.broker_id is not null
union all select broker_id,id,paid_on,-amount,'Payment',remarks,true from farm_private.broker_payments;
revoke all on farm_private.broker_entries from public,anon,authenticated,service_role;

create function farm_private.broker_statement(p_broker uuid,p_from date,p_to date,p_offset int)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.has_permission('brokers.read') then
   raise exception using errcode='42501',message='Broker ledger permission required.';
 end if;
 if p_from is null or p_to is null or p_from>p_to or p_offset is null or p_offset<0 then
   raise exception using errcode='22023',message='Check statement dates and page.';
 end if;
 if not exists(select from public.brokers where id=p_broker) then
   raise exception using errcode='P0404',message='Broker not found.';
 end if;
 with ledger as (
  select *,sum(delta) over(order by day,payment,id) as balance from farm_private.broker_entries where broker_id=p_broker
 ), page as (
  select id,day,detail,remarks,payment,abs(delta)::text as amount,balance::text as balance
  from ledger where day between p_from and p_to order by day desc,payment desc,id desc limit 50 offset p_offset
 )
 select jsonb_build_object('name',(select name from public.brokers where id=p_broker),
  'opening',coalesce(sum(delta) filter(where day<p_from),0)::text,
  'closing',coalesce(sum(delta) filter(where day<=p_to),0)::text,
  'current',coalesce(sum(delta),0)::text,
  'charged',coalesce(sum(delta) filter(where not payment and day between p_from and p_to),0)::text,
  'paid',coalesce(-sum(delta) filter(where payment and day between p_from and p_to),0)::text,
  'count',count(*) filter(where day between p_from and p_to),
  'entries',coalesce((select jsonb_agg(page order by day desc,payment desc,id desc) from page),'[]'))
 into result from ledger;
 return result;
end;
$$;

-- Serialize charges and payments for the same broker. Replays are checked
-- before the balance, which already includes the accepted payment.
create function farm_private.pay_broker(p_broker uuid,p_day date,p_amount text,p_remarks text,
 p_submission uuid,p_request uuid,p_confirmed_balance text)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior farm_private.broker_payments; result uuid; balance numeric; note text:=nullif(btrim(p_remarks),'');
begin
 if auth.uid() is null or not (public.has_permission('brokers.read') and public.has_permission('brokers.pay')) then
   raise exception using errcode='42501',message='Broker payment permission required.';
 end if;
 if p_day is null or p_submission is null or p_request is null or length(note)>500
 or p_amount is null or length(p_amount)>40 or p_amount !~ '^[0-9]+([.][0-9]{1,2})?$' or p_amount !~ '[1-9]' then
   raise exception using errcode='22023',message='Check payment amount, date and remarks.';
 end if;
 perform 1 from public.brokers where id=p_broker for update;
 if not found then raise exception using errcode='P0404',message='Broker not found.'; end if;
 select * into prior from farm_private.broker_payments where created_by=auth.uid() and submission_id=p_submission;
 if found then
   if row(prior.broker_id,prior.paid_on,prior.amount,prior.remarks) is distinct from row(p_broker,p_day,p_amount::numeric,note) then
     raise exception using errcode='P0409',message='Payment already recorded with different details.';
   end if;
   return prior.id;
 end if;
 select coalesce(sum(delta),0) into balance from farm_private.broker_entries where broker_id=p_broker;
 if (balance<p_amount::numeric or p_confirmed_balance is not null) and balance::text is distinct from p_confirmed_balance then
   raise exception using errcode='P0409',message='Reload the ledger and confirm the updated advance.';
 end if;
 insert into farm_private.broker_payments(broker_id,paid_on,amount,remarks,created_by,submission_id)
 values(p_broker,p_day,p_amount::numeric,note,auth.uid(),p_submission) returning id into result;
 insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
 values(auth.uid(),'broker.payment.recorded','broker_payment',result::text,p_request,
 jsonb_build_object('broker',p_broker,'amount',p_amount,'balanceBefore',balance,'advance',greatest(0,p_amount::numeric-balance)));
 return result;
end;
$$;

create function public.save_broker(p_id uuid,p_name text,p_request uuid)
returns uuid language sql security invoker set search_path=''
return farm_private.save_broker(p_id,p_name,p_request);
revoke all on function public.save_broker(uuid,text,uuid), farm_private.save_broker(uuid,text,uuid) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.save_broker(uuid,text,uuid), farm_private.save_broker(uuid,text,uuid) to authenticated;

create function public.broker_statement(p_broker uuid,p_from date,p_to date,p_offset int)
returns jsonb language sql security invoker set search_path=''
return farm_private.broker_statement(p_broker,p_from,p_to,p_offset);
revoke all on function public.broker_statement(uuid,date,date,int), farm_private.broker_statement(uuid,date,date,int) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.broker_statement(uuid,date,date,int), farm_private.broker_statement(uuid,date,date,int) to authenticated;

create function public.pay_broker(p_broker uuid,p_day date,p_amount text,p_remarks text,
 p_submission uuid,p_request uuid,p_confirmed_balance text)
returns uuid language sql security invoker set search_path=''
return farm_private.pay_broker(p_broker,p_day,p_amount,p_remarks,p_submission,p_request,p_confirmed_balance);
revoke all on function public.pay_broker(uuid,date,text,text,uuid,uuid,text), farm_private.pay_broker(uuid,date,text,text,uuid,uuid,text) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.pay_broker(uuid,date,text,text,uuid,uuid,text), farm_private.pay_broker(uuid,date,text,text,uuid,uuid,text) to authenticated;

create or replace function farm_private.save_receipt(
  p_sale_id uuid,p_paid_on date,p_amount text,p_submission_id uuid,p_request_id uuid,p_remarks text
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  note text:=nullif(btrim(p_remarks),'');
  actor uuid := auth.uid();
  amount_paid numeric;
  outstanding numeric;
  sale public.customer_sales;
  payment uuid;
  prior public.customer_payments;
begin
  if actor is null or not public.has_permission('payments.create') then
    raise exception using errcode='42501',message='Payment recording permission is required.';
  end if;
  if length(note)>500 or p_sale_id is null or p_paid_on is null or p_paid_on not between date '0001-01-01' and date '9999-12-31'
    or p_amount is null or char_length(p_amount)>40 or p_amount !~ '^[0-9]+([.][0-9]{1,2})?$'
    or p_amount !~ '[1-9]' or p_submission_id is null or p_request_id is null then
    raise exception using errcode='22023',message='Enter a sale, payment date and positive amount with up to two decimals.';
  end if;
  amount_paid := round(p_amount::numeric,2);

  update public.customer_sales set payment_terms=payment_terms where id=p_sale_id returning * into sale;
  if not found then raise exception using errcode='P0404',message='Customer sale not found.'; end if;
  if p_paid_on < sale.sold_on then raise exception using errcode='22023',message='Payment date must be on or after the sale date.'; end if;

  insert into public.customer_payments(sale_id,paid_on,amount,created_by,submission_id,remarks)
  values(p_sale_id,p_paid_on,amount_paid,actor,p_submission_id,note)
  on conflict (created_by,submission_id) do nothing returning id into payment;
  if payment is null then
    select * into strict prior from public.customer_payments where created_by=actor and submission_id=p_submission_id;
    if row(prior.sale_id,prior.paid_on,prior.amount,prior.remarks) is distinct from row(p_sale_id,p_paid_on,amount_paid,note) then
      raise exception using errcode='P0409',message='Submission already exists with different payment details.';
    end if;
    return prior.id;
  end if;
  select sale.total_amount-coalesce(sum(amount),0) into outstanding from public.customer_payments where sale_id=p_sale_id;
  if outstanding<0 then raise exception using errcode='P0409',message='Payment exceeds the outstanding balance for this sale.'; end if;

  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
  values(actor,'customer.payment.recorded','customer_payment',payment::text,p_request_id,
    jsonb_build_object('saleId',p_sale_id,'customerId',sale.customer_id,'amount',amount_paid,'paidOn',p_paid_on));
  return payment;
end;
$$;

create function public.save_receipt(
  p_sale_id uuid,p_paid_on date,p_amount text,p_submission_id uuid,p_request_id uuid,p_remarks text
)
returns uuid language sql security invoker set search_path=''
return farm_private.save_receipt(p_sale_id,p_paid_on,p_amount,p_submission_id,p_request_id,p_remarks);
revoke all on function public.save_receipt(uuid,date,text,uuid,uuid,text), farm_private.save_receipt(uuid,date,text,uuid,uuid,text) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.save_receipt(uuid,date,text,uuid,uuid,text), farm_private.save_receipt(uuid,date,text,uuid,uuid,text) to authenticated;

create or replace function farm_private.record_customer_payment(p_sale_id uuid,p_paid_on date,p_amount text,p_submission_id uuid,p_request_id uuid)
returns uuid language sql security invoker set search_path=''
return farm_private.save_receipt(p_sale_id,p_paid_on,p_amount,p_submission_id,p_request_id,null);

create or replace function farm_private.receive_material(
  p_ingredient_id uuid, p_supplier_id uuid, p_purchased_on date,
  p_quantity_kg text, p_purchase_cost text, p_rate text, p_broker uuid, p_method text, p_value text, p_submission_id uuid, p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  quantity numeric;
  fee numeric:=0;
  material numeric;
  price text:=coalesce(p_rate,p_purchase_cost);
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
    or num_nonnulls(p_purchase_cost,p_rate)<>1 or char_length(price)>40 or price !~ '^[0-9]+([.][0-9]+)?$'
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter an ingredient, supplier, date, quantity and purchase cost.';
  end if;
  quantity := p_quantity_kg::numeric;
  material:=case when p_rate is null then price::numeric else round(quantity*price::numeric,2) end;
  if num_nonnulls(p_broker,p_method,p_value) not in (0,3)
    or p_method not in ('fixed','kg','quintal','percent') or char_length(p_value)>40
    or p_value !~ '^[0-9]+([.][0-9]+)?$' then
    raise exception using errcode='22023', message='Choose a broker and enter a valid brokerage method and value.';
  end if;
  if p_broker is not null then
    perform 1 from public.brokers where id=p_broker for update;
    if not found then raise exception using errcode='P0404',message='Broker not found.'; end if;
    fee:=round(p_value::numeric * case p_method when 'kg' then quantity when 'quintal' then quantity*0.01
      when 'percent' then material*0.01 else 1 end,2);
  end if;
  cost:=material+fee;
  if quantity <= 0 then
    raise exception using errcode = '22023', message = 'Enter a quantity greater than zero.';
  end if;

  insert into public.ingredient_purchases
    (ingredient_id, supplier_id, purchased_on, quantity_kg, purchase_cost, created_by, submission_id, material_rate,broker_id,brokerage_method,brokerage_value,brokerage)
  values (p_ingredient_id, p_supplier_id, p_purchased_on, quantity, cost, actor, p_submission_id,p_rate::numeric,p_broker,p_method,p_value::numeric,fee)
  on conflict (created_by, submission_id) do nothing returning id into entry_id;
  if entry_id is null then
    select * into strict entry from public.ingredient_purchases
    where created_by = actor and submission_id = p_submission_id;
    if row(entry.ingredient_id, entry.supplier_id, entry.purchased_on, entry.quantity_kg, entry.purchase_cost,entry.material_rate,entry.broker_id,entry.brokerage_method,entry.brokerage_value)
       is distinct from row(p_ingredient_id, p_supplier_id, p_purchased_on, quantity, cost,p_rate::numeric,p_broker,p_method,p_value::numeric) then
      raise exception using errcode = 'P0409', message = 'Submission already exists with different purchase details.';
    end if;
    return entry.id;
  end if;

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'ingredient.purchase.recorded', 'ingredient_purchase', entry_id::text, p_request_id,
    jsonb_build_object('ingredientId', p_ingredient_id, 'supplierId', p_supplier_id,
      'purchasedOn', p_purchased_on, 'quantityKg', quantity, 'purchaseCost',cost,'broker',p_broker,'brokerage',fee));
  return entry_id;
exception when foreign_key_violation then
  raise exception using errcode = 'P0404', message = 'Ingredient or supplier not found.';
end;
$$;

create function public.receive_material(
  p_ingredient_id uuid, p_supplier_id uuid, p_purchased_on date,
  p_quantity_kg text, p_purchase_cost text, p_rate text, p_broker uuid, p_method text, p_value text, p_submission_id uuid, p_request_id uuid
)
returns uuid language sql security invoker set search_path=''
return farm_private.receive_material(p_ingredient_id,p_supplier_id,p_purchased_on,p_quantity_kg,p_purchase_cost,p_rate,p_broker,p_method,p_value,p_submission_id,p_request_id);
revoke all on function public.receive_material(uuid,uuid,date,text,text,text,uuid,text,text,uuid,uuid), farm_private.receive_material(uuid,uuid,date,text,text,text,uuid,text,text,uuid,uuid) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function public.receive_material(uuid,uuid,date,text,text,text,uuid,text,text,uuid,uuid), farm_private.receive_material(uuid,uuid,date,text,text,text,uuid,text,text,uuid,uuid) to authenticated;

create or replace function farm_private.record_ingredient_purchase(
 p_ingredient_id uuid,p_supplier_id uuid,p_purchased_on date,p_quantity_kg text,p_purchase_cost text,p_submission_id uuid,p_request_id uuid)
returns uuid language sql security invoker set search_path=''
return farm_private.receive_material(p_ingredient_id,p_supplier_id,p_purchased_on,p_quantity_kg,p_purchase_cost,null,null,null,null,p_submission_id,p_request_id);

create or replace view public.spending_report_entries with (security_invoker = true) as
select p.id as record_id, 'ingredient'::text as record_type, 'ingredient'::text as category_key,
  'Feed ingredients'::text as category_name, p.purchased_on as entry_date,
  p.ingredient as description, p.supplier as supplier, p.quantity_kg || ' kg' as quantity,
  p.purchase_cost as amount, null::text as payment_method, case when p.broker is not null then concat('Material ₹',p.material_cost,' · ',p.broker,' brokerage ₹',p.brokerage) end as remarks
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
select e.id,'expense','expense:' || e.category_id::text,c.name,e.expense_date,c.name,null,null,
  coalesce(e.corrected_amount,e.amount)::text,e.payment_method,e.remarks
from public.expenses e join public.expense_categories c on c.id = e.category_id;

create or replace function farm_private.ledger_report(p_kind text,p_from date,p_to date,p_customer uuid,p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; choices jsonb; today date:=(now() at time zone 'Asia/Kolkata')::date;
begin
  if auth.uid() is null or not (case p_kind
      when 'trays' then public.has_permission('trays.read')
      when 'sales' then public.has_permission('receivables.read')
      else false end) then raise insufficient_privilege; end if;
  if p_from is null or p_to is null or p_from>p_to or p_offset is null or p_offset<0 then raise invalid_parameter_value; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) order by name),'[]') into choices from public.customers;
  if p_kind='trays' then
    with activity as (
      select s.id,s.sold_on as day,c.name customer,'Dispatch' as kind,e.plastic_tray_count plastic,e.paper_tray_count paper
      from public.customer_sales s join public.egg_sales e on s.id=e.sale_id join public.customers c on c.id=s.customer_id
      where s.sold_on between p_from and p_to and (p_customer is null or s.customer_id=p_customer)
        and (e.plastic_tray_count>0 or e.paper_tray_count>0)
      union all
      select t.id,t.recorded_on,c.name,t.kind,-t.quantity,0 from public.plastic_tray_activity t join public.customers c on c.id=t.customer_id
      where t.recorded_on between p_from and p_to and (p_customer is null or t.customer_id=p_customer)
    )
    select jsonb_build_object('count',count(*),'summary',jsonb_build_array(
      'Plastic issued',coalesce(sum(plastic) filter(where plastic>0),0)::text,
      'Good returns',coalesce(-sum(plastic) filter(where kind='good'),0)::text,
      'Damaged returns',coalesce(-sum(plastic) filter(where kind='damaged'),0)::text,
      'Adjustments',coalesce(-sum(plastic) filter(where kind='adjustment'),0)::text,
      'Paper dispatched',coalesce(sum(paper),0)::text,
      'Plastic outstanding now',(select coalesce(sum(outstanding),0)::text from farm_private.plastic_tray_totals where p_customer is null or id=p_customer)),
      'entries',coalesce((select jsonb_agg(to_jsonb(part) order by day desc,id) from
        (select * from activity order by day desc,id limit 50 offset p_offset) part),'[]')) into result from activity;
  else
    with sales as (
      select b.*,case when e.sale_id is null then 'Feed' else 'Egg' end product
      from farm_private.sale_payment_balances b left join public.egg_sales e on b.id=e.sale_id
      where p_customer is null or b.customer_id=p_customer
    ), activity as (
      select id,id sale_id,sold_on as day,customer_name customer,product||' sale' kind,total_amount amount,due_on,outstanding,null::text remarks
      from sales where sold_on between p_from and p_to
      union all
      select p.id,p.sale_id,p.paid_on,s.customer_name,s.product||' payment',p.amount,null,null,p.remarks
      from sales s join public.customer_payments p on p.sale_id=s.id where p.paid_on between p_from and p_to
    )
    select jsonb_build_object('count',count(*),'summary',jsonb_build_array(
      'Egg sales',coalesce(sum(amount) filter(where kind='Egg sale'),0)::text,
      'Feed sales',coalesce(sum(amount) filter(where kind='Feed sale'),0)::text,
      'Payments received',coalesce(sum(amount) filter(where due_on is null),0)::text,
      'Outstanding now',(select coalesce(sum(outstanding),0)::text from sales),
      'Overdue now',(select coalesce(sum(outstanding),0)::text from sales where due_on<today)),
      'entries',coalesce((select jsonb_agg(to_jsonb(part) order by day desc,id) from
        (select id,sale_id,day,customer,kind,amount::text,due_on,outstanding::text,remarks from activity order by day desc,id limit 50 offset p_offset) part),'[]'))
      into result from activity;
  end if;
  return result||jsonb_build_object('choices',choices);
end;
$$;

create or replace view farm_private.postings with (security_invoker=true) as
select 'customer_sales' as kind,r.id,r.sold_on as booked,
  concat(c.name,' · ',coalesce(g.name||' · '||e.egg_count||' eggs · '||e.plastic_tray_count||' plastic / '||e.paper_tray_count||' paper trays',
    f.name||' · '||s.quantity_kg||' kg'),' · ₹',r.total_amount) as label,
  to_jsonb(r)||coalesce(to_jsonb(e),to_jsonb(s))||
    jsonb_build_object('allocations',(select jsonb_agg(a order by a.collection_id,a.purchase_id)
      from farm_private.egg_sale_allocations a where a.sale_id=r.id)) as snapshot,
  array['sold_on','due_on','payment_terms','unit_price']||case when e.sale_id is null then array['quantity_kg']
    else array['egg_count','plastic_tray_count','paper_tray_count'] end as editable
from public.customer_sales r join public.customers c on r.customer_id=c.id
left join public.egg_sales e on r.id=e.sale_id left join public.egg_grades g on e.grade_id=g.id
left join public.feed_sales s on r.id=s.sale_id left join public.feed_formulas f on f.id=s.formula_id
union all select 'customer_payments',r.id,r.paid_on,concat(c.name,' · ₹',r.amount,' · Sale ',s.id),to_jsonb(r),array['paid_on','amount','remarks']
from public.customer_payments r join public.customer_sales s on r.sale_id=s.id join public.customers c on s.customer_id=c.id
union all select 'plastic_tray_activity',r.id,r.recorded_on,concat(c.name,' · ',r.quantity,' ',r.kind),to_jsonb(r),array['recorded_on','quantity','kind']
from public.plastic_tray_activity r join public.customers c on r.customer_id=c.id
union all select 'paper_tray_purchases',r.id,r.purchased_on,concat(s.name,' · ',r.quantity,' trays · ₹',r.purchase_cost),to_jsonb(r),array['purchased_on','quantity','purchase_cost']
from public.paper_tray_purchases r join public.suppliers s on r.supplier_id=s.id
union all select 'egg_purchases',r.id,r.purchased_on,concat(r.source_name,' · ',g.name,' · ',r.egg_count,' eggs · ₹',r.purchase_cost),to_jsonb(r),array['purchased_on','source_name','egg_count','purchase_cost']
from public.egg_purchases r join public.egg_grades g on r.grade_id=g.id
union all select 'egg_storage_movements',r.id,r.moved_on,concat(l.name,' · ',r.direction,' · ',g.name,' · ',r.egg_count,' eggs'),
  to_jsonb(r)||jsonb_build_object('allocations',(select jsonb_agg(a order by a.collection_id,a.purchase_id,a.dirty)
    from farm_private.egg_storage_allocations a where a.movement_id=r.id)),array['moved_on','egg_count']
from public.egg_storage_movements r join public.egg_grades g on r.grade_id=g.id join public.cold_storage_locations l on r.location_id=l.id
union all select 'egg_collections',r.id,r.collection_date,concat(s.name,' · ',r.shift,' · ',g.name,' · ',r.total_egg_count,' eggs'),
  to_jsonb(r),array['collection_date','shift','good_egg_count','cracked_egg_count','dirty_egg_count']
from public.egg_collections r join public.egg_grades g on r.grade_id=g.id join public.sheds s on r.shed_id=s.id
union all select 'flocks',r.id,r.arrival_date,concat(r.batch_code,' · ',r.birds_housed,' birds'),
  to_jsonb(r)||jsonb_build_object('placements',(select jsonb_agg(p order by p.shed_id) from public.flock_placements p where p.flock_id=r.id),
    'counts',(select jsonb_agg(l order by l.shed_id,l.observed_on) from farm_private.laying_counts l where l.flock_id=r.id)),array['batch_code','arrival_date','age_at_arrival','age_unit']
from public.flocks r
union all select 'flock_stages',r.id,(r.recorded_at at time zone 'Asia/Kolkata')::date,concat(f.batch_code,' · ',r.stage),
  to_jsonb(r),array['stage'] from public.flock_stages r join public.flocks f on f.id=r.flock_id
union all select 'vaccinations',r.id,r.vaccination_date,concat_ws(' · ',v.name,f.batch_code,s.name),
  to_jsonb(r),array['vaccination_date','remarks'] from public.vaccinations r join public.vaccines v on v.id=r.vaccine_id
  left join public.flocks f on f.id=r.flock_id left join public.sheds s on s.id=r.shed_id
union all select 'flock_movements',r.id,r.movement_date,concat(f.batch_code,' · ',a.name,' → ',b.name,' · ',r.bird_count,' birds'),
  to_jsonb(r),array['movement_date','bird_count'] from public.flock_movements r join public.flocks f on f.id=r.flock_id
  join public.sheds a on a.id=r.source_shed_id join public.sheds b on b.id=r.destination_shed_id
union all select 'flock_mortality',r.id,r.recorded_date,concat(f.batch_code,' · ',s.name,' · ',coalesce(r.corrected_bird_count,r.bird_count),' birds'),
  to_jsonb(r),array['recorded_date','bird_count','remarks'] from public.flock_mortality r join public.flocks f on f.id=r.flock_id join public.sheds s on s.id=r.shed_id
union all select 'expenses',r.id,r.expense_date,concat(c.name,' · ₹',coalesce(r.corrected_amount,r.amount)),
  to_jsonb(r),array['expense_date','amount','payment_method','remarks'] from public.expenses r join public.expense_categories c on c.id=r.category_id
union all select 'medicine_purchases',r.id,r.purchased_on,concat(coalesce(m.name,v.name),' · ',s.name,' · ₹',coalesce(r.corrected_purchase_cost,r.purchase_cost)),
  to_jsonb(r),array['purchased_on','quantity','purchase_cost'] from public.medicine_purchases r join public.suppliers s on s.id=r.supplier_id
  left join public.medicines m on m.id=r.medicine_id left join public.vaccines v on v.id=r.vaccine_id
union all select 'chick_purchases',r.id,r.purchased_on,concat(f.batch_code,' · ',s.name,' · ₹',r.purchase_cost),
  to_jsonb(r),array['purchased_on','purchase_cost'] from public.chick_purchases r join public.flocks f on f.id=r.flock_id join public.suppliers s on s.id=r.supplier_id
union all select 'ingredient_purchases',r.id,r.purchased_on,concat(i.name,' · ',s.name,' · ',r.quantity_kg,' kg · ₹',r.purchase_cost),
  to_jsonb(r)||jsonb_build_object('material_cost',r.purchase_cost-r.brokerage,
    'broker_balance',(select sum(delta)::text from farm_private.broker_entries where broker_id=r.broker_id)),
  array['purchased_on','quantity_kg',case when r.material_rate is null then 'material_cost' else 'material_rate' end]
   ||case when r.broker_id is null then '{}'::text[] else array['brokerage_method','brokerage_value'] end from public.ingredient_purchases r
  join public.feed_ingredients i on i.id=r.ingredient_id join public.suppliers s on s.id=r.supplier_id
union all select 'feed_batches',r.id,r.produced_on,concat(f.name,' v',v.version,' · ',r.produced_kg,' kg · ₹',round(r.ingredient_cost,2)),
  to_jsonb(r)||jsonb_build_object('uses',(select jsonb_agg(u order by u.ingredient_id) from farm_private.feed_ingredient_uses u where u.batch_id=r.id)),
  array['produced_on','produced_kg'] from public.feed_batches r join public.feed_formula_versions v on v.id=r.formula_version_id join public.feed_formulas f on f.id=v.formula_id
union all select 'feed_shed_movements',r.id,r.moved_on,concat(f.name,' · ',r.direction,' · ',s.name,' · ',r.quantity_kg,' kg'),
  to_jsonb(r),array['moved_on','quantity_kg'] from public.feed_shed_movements r join public.feed_formulas f on f.id=r.formula_id join public.sheds s on s.id=r.shed_id
union all select 'broker_payments',r.id,r.paid_on,concat(b.name,' · ₹',r.amount),
 to_jsonb(r)||jsonb_build_object('broker_balance',(select sum(delta)::text from farm_private.broker_entries where broker_id=r.broker_id)),
 array['paid_on','amount','remarks'] from farm_private.broker_payments r join public.brokers b on r.broker_id=b.id;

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
  if p_kind in ('ingredient_purchases','broker_payments') then
    select result||jsonb_build_object('brokerEffect',jsonb_build_object('balance',p.snapshot->>'broker_balance',
      'name',b.name,'charge',coalesce(p.snapshot->>'brokerage','0'),'paid',coalesce(p.snapshot->>'amount','0')))
      into result from farm_private.postings p left join public.brokers b on b.id=(p.snapshot->>'broker_id')::uuid
      where p.kind=p_kind and p.id=p_id;
  end if;
  return result;
end;
$$;

create or replace function farm_private.repost(k text,r jsonb,request uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
begin
  if k='customer_payments' then
    return farm_private.save_receipt((r->>'sale_id')::uuid,(r->>'paid_on')::date,r->>'amount',gen_random_uuid(),request,r->>'remarks');
  elsif k='ingredient_purchases' then
    return farm_private.receive_material((r->>'ingredient_id')::uuid,(r->>'supplier_id')::uuid,(r->>'purchased_on')::date,
      r->>'quantity_kg',case when r->>'material_rate' is null then r->>'material_cost' end,r->>'material_rate',
      (r->>'broker_id')::uuid,r->>'brokerage_method',r->>'brokerage_value',gen_random_uuid(),request);
  elsif k='broker_payments' then
    return farm_private.pay_broker((r->>'broker_id')::uuid,(r->>'paid_on')::date,r->>'amount',r->>'remarks',
      gen_random_uuid(),request,(select coalesce(sum(delta),0)::text from farm_private.broker_entries where broker_id=(r->>'broker_id')::uuid));
  end if;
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

create or replace function farm_private.change_posting(p_kind text,p_id uuid,p_token text,p_fields jsonb,p_reason text,p_request uuid)
returns uuid language plpgsql security definer set search_path='' as $$
<<change_posting>> declare
  review jsonb; data jsonb; replacement uuid; prior public.audit_events;
  actor uuid:=auth.uid(); reason text:=nullif(btrim(p_reason),''); signature text;
begin
  perform farm_private.require_correction_admin();
  if reason is null or char_length(reason)>500 or p_request is null or p_id is null or p_kind is null or p_token is null then
    raise exception using errcode='22023',message='Review the entry and give a reason.';
  end if;
  signature:=encode(sha256(convert_to(jsonb_build_array(p_kind,p_id,p_token,p_fields,reason)::text,'UTF8')),'hex');

  -- No lock is held during human review. Fail immediately on competing writes, then
  -- re-read the complete set before posting. Readers can still query every ledger.
  lock table public.flocks,public.flock_placements,public.flock_stages,public.flock_movements,public.flock_mortality,
    public.vaccinations,farm_private.laying_counts,public.egg_collections,public.egg_purchases,public.egg_storage_movements,
    public.customer_sales,public.customer_payments,public.plastic_tray_activity,public.paper_tray_purchases,
    public.expenses,public.chick_purchases,public.medicine_purchases,public.ingredient_purchases,
    farm_private.broker_payments,public.feed_batches,public.feed_shed_movements in share row exclusive mode nowait;
  select * into prior from public.audit_events where action='posting.reversed' and actor_id=actor and request_id=p_request;
  if found then
    if prior.metadata->>'signature' is distinct from signature then raise exception using errcode='P0409',message='This request has already been used.'; end if;
    return coalesce((prior.metadata->>'replacement')::uuid,p_id);
  end if;
  if exists(select from farm_private.reversed_entries where request_id=p_request) then raise invalid_parameter_value; end if;
  review:=farm_private.review_posting(p_kind,p_id);
  if review->>'token' is distinct from p_token then
    raise exception using errcode='P0409',message='The entry or its linked records changed. Reload and review again.';
  end if;
  if p_fields is not null and (jsonb_typeof(p_fields)<>'object' or p_fields=review->'fields'
    or exists(select from jsonb_each(p_fields) e where not ((review->'fields') ? e.key) or jsonb_typeof(e.value)<>'string')
    or exists(select from jsonb_object_keys(review->'fields') k where not (p_fields ? k))) then
    raise exception using errcode='22023',message='Check the editable fields and change at least one value.';
  end if;

  insert into farm_private.reversed_entries(kind,id,booked,label,snapshot,original_actor,original_submission,request_id,reversed_by,reason)
    select kind,id,booked,label,snapshot,(snapshot->>'created_by')::uuid,(snapshot->>'submission_id')::uuid,p_request,actor,reason
    from farm_private.reversal_set(p_kind,p_id);
  select snapshot into strict data from farm_private.reversed_entries where kind=p_kind and id=p_id;

  if p_kind='flock_mortality' then
    update public.flock_placements set live_bird_count=live_bird_count+coalesce(data->>'corrected_bird_count',data->>'bird_count')::int
      where flock_id=(data->>'flock_id')::uuid and shed_id=(data->>'shed_id')::uuid;
  elsif p_kind='flock_movements' then
    update public.flock_placements set live_bird_count=live_bird_count-(data->>'bird_count')::int
      where flock_id=(data->>'flock_id')::uuid and shed_id=(data->>'destination_shed_id')::uuid
        and live_bird_count>=(data->>'bird_count')::int;
    if not found then raise exception using errcode='P0409',message='Insufficient birds at the destination. Review later movements and losses.'; end if;
    update public.flock_placements set live_bird_count=live_bird_count+(data->>'bird_count')::int
      where flock_id=(data->>'flock_id')::uuid and shed_id=(data->>'source_shed_id')::uuid;
  end if;
  if p_kind='broker_payments' then delete from farm_private.broker_payments where id=p_id; end if;
  delete from public.plastic_tray_activity t using farm_private.reversed_entries r
    where r.request_id=p_request and r.kind='plastic_tray_activity' and t.id=r.id;
  delete from public.customer_payments p using farm_private.reversed_entries r
    where r.request_id=p_request and r.kind='customer_payments' and p.id=r.id;
  delete from farm_private.egg_sale_allocations a using farm_private.reversed_entries r
    where r.request_id=p_request and r.kind='customer_sales' and a.sale_id=r.id;
  delete from public.egg_sales e using farm_private.reversed_entries r
    where r.request_id=p_request and r.kind='customer_sales' and e.sale_id=r.id;
  delete from public.feed_sales s using farm_private.reversed_entries r
    where r.request_id=p_request and r.kind='customer_sales' and s.sale_id=r.id;
  delete from public.customer_sales s using farm_private.reversed_entries r
    where r.request_id=p_request and r.kind='customer_sales' and s.id=r.id;
  delete from farm_private.egg_storage_allocations a using farm_private.reversed_entries r
    where r.request_id=p_request and r.kind='egg_storage_movements' and a.movement_id=r.id;
  delete from public.egg_storage_movements m using farm_private.reversed_entries r
    where r.request_id=p_request and r.kind='egg_storage_movements' and m.id=r.id;
  delete from public.egg_collections c using farm_private.reversed_entries r
    where r.request_id=p_request and r.kind='egg_collections' and c.id=r.id;
  if p_kind='feed_batches' then delete from farm_private.feed_ingredient_uses where batch_id=p_id; end if;
  if p_kind='flocks' then
    delete from farm_private.laying_counts where flock_id=p_id;
    delete from public.flock_mortality where flock_id=p_id;
    delete from public.flock_movements where flock_id=p_id;
    delete from public.vaccinations where flock_id=p_id;
    delete from public.flock_stages where flock_id=p_id;
    delete from public.chick_purchases where flock_id=p_id;
    delete from public.flock_placements where flock_id=p_id;
    delete from public.flocks where id=p_id;
  elsif p_kind in ('flock_stages','flock_movements','flock_mortality','vaccinations','chick_purchases',
    'egg_purchases','paper_tray_purchases','expenses','medicine_purchases',
    'ingredient_purchases','feed_batches','feed_shed_movements') then
    execute format('delete from public.%I where id=$1',p_kind) using p_id;
  end if;
  if p_fields is not null then
    if exists(select from jsonb_each_text(p_fields) e
      where (e.key like '%\_date' or e.key like '%\_on') and e.value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then
      raise exception using errcode='22023',message='Enter complete dates in YYYY-MM-DD format.';
    end if;
    replacement:=farm_private.repost(p_kind,data||p_fields,p_request);
    update farm_private.reversed_entries set replacement=change_posting.replacement where kind=p_kind and id=p_id;
  end if;
  if p_kind in ('egg_collections','egg_purchases','egg_storage_movements','flocks','customer_sales',
    'plastic_tray_activity','feed_batches','feed_shed_movements','ingredient_purchases') then
    perform farm_private.check_reversal_balances();
  end if;
  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
    values(actor,'posting.reversed',p_kind,p_id::text,p_request,jsonb_build_object(
      'reason',reason,'signature',signature,'reversed',review->'entries','before',review->'fields','after',p_fields,'replacement',replacement));
  return coalesce(replacement,p_id);
exception when lock_not_available or deadlock_detected then
  raise exception using errcode='P0409',message='Another posting is in progress. Review and retry.';
end;
$$;
