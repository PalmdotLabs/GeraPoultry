insert into public.permissions (code, name, description) values
  ('eggs.sales.create', 'Record egg sales', 'Sell eligible available eggs and record tray dispatch.'),
  ('eggs.sales.read', 'Read egg sales', 'View egg sale history.'),
  ('payments.create', 'Record customer payments', 'Allocate payment to a posted customer sale.'),
  ('receivables.read', 'Read customer receivables', 'View customer balances and payment history.'),
  ('trays.create', 'Record tray activity', 'Record good and damaged plastic tray returns.'),
  ('trays.read', 'Read tray ledger', 'View tray balances, returns and dispatches.');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'admin' and r.is_system and p.code in (
  'eggs.sales.create', 'eggs.sales.read', 'payments.create', 'receivables.read', 'trays.create', 'trays.read'
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120 and name !~ '^[[:space:]]|[[:space:]]$')
);
create unique index customers_name_unique on public.customers(lower(name));

-- Payment allocation is shared by sale types. Only egg sale posting is available today.
create table public.customer_sales (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id),
  sold_on date not null check (sold_on between date '0001-01-01' and date '9999-12-31'),
  due_on date not null check (due_on between sold_on and date '9999-12-31'),
  payment_terms text not null check (char_length(payment_terms) between 1 and 120),
  total_amount numeric not null check (total_amount > 0 and total_amount < 'Infinity'::numeric),
  created_by uuid not null references public.profiles(id),
  submission_id uuid not null,
  unique (created_by, submission_id)
);
create index customer_sales_customer_idx on public.customer_sales(customer_id);
create index customer_sales_date_idx on public.customer_sales(sold_on desc, id);

create table public.egg_sales (
  sale_id uuid primary key references public.customer_sales(id),
  grade_id uuid not null references public.egg_grades(id),
  egg_count integer not null check (egg_count > 0),
  unit_price numeric not null check (unit_price > 0 and unit_price < 'Infinity'::numeric),
  tray_type text not null check (tray_type in ('plastic','paper')),
  tray_count integer not null check (tray_count >= 0)
);
create index egg_sales_grade_idx on public.egg_sales(grade_id);

create table farm_private.egg_sale_allocations (
  sale_id uuid not null references public.egg_sales(sale_id),
  collection_id uuid references public.egg_collections(id),
  purchase_id uuid references public.egg_purchases(id),
  egg_count integer not null check (egg_count > 0),
  check (num_nonnulls(collection_id, purchase_id) = 1),
  unique nulls not distinct (sale_id, collection_id, purchase_id)
);
create index egg_sale_allocations_collection_idx on farm_private.egg_sale_allocations(collection_id) where collection_id is not null;
create index egg_sale_allocations_purchase_idx on farm_private.egg_sale_allocations(purchase_id) where purchase_id is not null;
alter table farm_private.egg_sale_allocations enable row level security;
revoke all on farm_private.egg_sale_allocations from public, anon, authenticated;

create table public.customer_payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.customer_sales(id),
  paid_on date not null check (paid_on between date '0001-01-01' and date '9999-12-31'),
  amount numeric not null check (amount > 0 and amount < 'Infinity'::numeric),
  created_by uuid not null references public.profiles(id),
  submission_id uuid not null,
  unique (created_by, submission_id)
);
create index customer_payments_sale_idx on public.customer_payments(sale_id);
create index customer_payments_date_idx on public.customer_payments(paid_on desc, id);

create table public.plastic_tray_activity (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id),
  recorded_on date not null check (recorded_on between date '0001-01-01' and date '9999-12-31'),
  kind text not null check (kind in ('good','damaged','adjustment')),
  quantity integer not null check (quantity > 0),
  created_by uuid not null references public.profiles(id),
  submission_id uuid not null,
  unique (created_by, submission_id)
);
create index plastic_tray_activity_customer_idx on public.plastic_tray_activity(customer_id);
create index plastic_tray_activity_date_idx on public.plastic_tray_activity(recorded_on desc, id);

create table public.paper_tray_purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id),
  purchased_on date not null check (purchased_on between date '0001-01-01' and date '9999-12-31'),
  quantity integer not null check (quantity > 0),
  purchase_cost numeric not null check (purchase_cost >= 0 and purchase_cost < 'Infinity'::numeric),
  created_by uuid not null references public.profiles(id),
  submission_id uuid not null,
  unique (created_by, submission_id)
);
create index paper_tray_purchase_supplier_idx on public.paper_tray_purchases(supplier_id);
create index paper_tray_purchase_date_idx on public.paper_tray_purchases(purchased_on desc, id);

alter table public.customers enable row level security;
alter table public.customer_sales enable row level security;
alter table public.egg_sales enable row level security;
alter table public.customer_payments enable row level security;
alter table public.plastic_tray_activity enable row level security;
alter table public.paper_tray_purchases enable row level security;

revoke all on public.customers, public.customer_sales, public.egg_sales, public.customer_payments,
  public.plastic_tray_activity, public.paper_tray_purchases from public, anon, authenticated;
grant select on public.customers to authenticated;
grant select (id,customer_id,sold_on,due_on,payment_terms,total_amount) on public.customer_sales to authenticated;
grant select on public.egg_sales to authenticated;
grant select (id,sale_id,paid_on,amount) on public.customer_payments to authenticated;
grant select (id,customer_id,recorded_on,kind,quantity) on public.plastic_tray_activity to authenticated;
grant select (id,supplier_id,purchased_on,quantity,purchase_cost) on public.paper_tray_purchases to authenticated;

create policy customers_read on public.customers for select to authenticated using ((
  select public.has_permission('eggs.sales.create') or public.has_permission('eggs.sales.read')
    or public.has_permission('receivables.read') or public.has_permission('trays.create') or public.has_permission('trays.read')
));
create policy egg_grades_sales on public.egg_grades for select to authenticated using ((
  select public.has_permission('eggs.sales.create') or public.has_permission('eggs.sales.read')
));
create policy customer_sales_read on public.customer_sales for select to authenticated
using ((select public.has_permission('eggs.sales.read') or public.has_permission('receivables.read')));
create policy egg_sales_read on public.egg_sales for select to authenticated
using ((select public.has_permission('eggs.sales.read')));
create policy customer_payments_read on public.customer_payments for select to authenticated
using ((select public.has_permission('receivables.read')));
create policy plastic_tray_activity_read on public.plastic_tray_activity for select to authenticated
using ((select public.has_permission('trays.read')));
create policy paper_tray_purchases_read on public.paper_tray_purchases for select to authenticated
using ((select public.has_permission('purchases.read')));

create or replace view farm_private.egg_lot_balances with (security_invoker = true) as
with receipts as (
  select c.grade_id, c.id as receipt_id, c.collection_date as received_on, false as purchased,
    q.dirty, q.quantity
  from public.egg_collections c
  cross join lateral (values (false, c.good_egg_count), (true, c.dirty_egg_count)) q(dirty, quantity)
  where q.quantity > 0
  union all
  select p.grade_id, p.id, p.purchased_on, true, false, p.egg_count from public.egg_purchases p
), cold as (
  select coalesce(a.collection_id, a.purchase_id) as receipt_id, a.purchase_id is not null as purchased,
    a.dirty, sum(a.cold_delta) as quantity
  from farm_private.egg_storage_allocations a group by 1,2,3
), sold as (
  select coalesce(a.collection_id, a.purchase_id) as receipt_id, a.purchase_id is not null as purchased,
    sum(a.egg_count) as quantity
  from farm_private.egg_sale_allocations a group by 1,2
)
select r.grade_id, r.receipt_id, r.received_on, r.purchased, r.dirty,
  r.quantity - coalesce(c.quantity, 0) - coalesce(sold.quantity, 0) as available_eggs,
  coalesce(c.quantity, 0) as cold_eggs
from receipts r left join cold c using (receipt_id, purchased, dirty)
left join sold on sold.receipt_id=r.receipt_id and sold.purchased=r.purchased and not r.dirty;

create or replace function farm_private.get_egg_stock()
returns table(grade_id uuid, grade_name text, farm_good_count text, farm_dirty_count text, purchased_count text, stock_count text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_permission('eggs.stock.read') then
    raise exception using errcode = '42501', message = 'Egg stock read permission is required.';
  end if;
  return query select s.grade_id, s.grade_name, sum(s.farm_good_count::numeric)::text,
    sum(s.farm_dirty_count::numeric)::text, sum(s.purchased_count::numeric)::text, sum(s.stock_count::numeric)::text
  from farm_private.get_egg_storage_stock() s group by s.grade_id,s.grade_name order by s.grade_name;
end;
$$;

create view public.egg_sale_history with (security_invoker = true) as
select s.id, c.name as customer_name, g.name as grade_name, s.sold_on, s.due_on, s.payment_terms,
  e.egg_count, trim_scale(e.unit_price)::text as unit_price, s.total_amount::text as total_amount, e.tray_type, e.tray_count
from public.egg_sales e join public.customer_sales s on s.id=e.sale_id
join public.customers c on c.id=s.customer_id join public.egg_grades g on g.id=e.grade_id;

create view public.customer_payment_history with (security_invoker = true) as
select p.id, p.sale_id, c.name as customer_name, p.paid_on, p.amount::text as amount
from public.customer_payments p join public.customer_sales s on s.id=p.sale_id
join public.customers c on c.id=s.customer_id;

create view public.plastic_tray_history with (security_invoker = true) as
select t.id, c.name as customer_name, t.recorded_on, t.kind, t.quantity
from public.plastic_tray_activity t join public.customers c on c.id=t.customer_id;

create view public.paper_tray_purchase_history with (security_invoker = true) as
select t.id, s.name as supplier_name, t.purchased_on, t.quantity, t.purchase_cost::text as purchase_cost
from public.paper_tray_purchases t join public.suppliers s on s.id=t.supplier_id;

revoke all on public.egg_sale_history, public.customer_payment_history, public.plastic_tray_history, public.paper_tray_purchase_history from public,anon,authenticated;
grant select on public.egg_sale_history, public.customer_payment_history, public.plastic_tray_history, public.paper_tray_purchase_history to authenticated;

create function farm_private.create_customer(p_name text,p_request_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare label text := btrim(p_name); customer uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p where p.id=auth.uid() and public.is_active_authoritative_admin(p.id,p.is_active)
  ) then raise exception using errcode='42501',message='System administrator access is required.'; end if;
  if label is null or char_length(label) not between 1 and 120 or label ~ '^[[:space:]]|[[:space:]]$'
    or p_request_id is null then raise exception using errcode='22023',message='Enter a customer name.'; end if;
  insert into public.customers(name) values(label) on conflict (lower(name)) do nothing returning id into customer;
  if customer is null then return (select id from public.customers where lower(name)=lower(label)); end if;
  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
  values(auth.uid(),'customer.created','customer',customer::text,p_request_id,jsonb_build_object('name',label));
  return customer;
end;
$$;

create function farm_private.record_egg_sale(
  p_customer_id uuid,p_grade_id uuid,p_sold_on date,p_due_on date,p_terms text,p_egg_count integer,
  p_unit_price text,p_tray_type text,p_tray_count integer,p_submission_id uuid,p_request_id uuid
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
    or p_tray_type is null or p_tray_type not in ('plastic','paper') or p_tray_count is null or p_tray_count < 0
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode='22023',message='Enter a customer, grade, quantity, price, tray type and payment terms with a due date.';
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
      prior_egg.egg_count,prior_egg.unit_price,prior_egg.tray_type,prior_egg.tray_count)
      is distinct from row(p_customer_id,p_sold_on,p_due_on,terms,p_grade_id,p_egg_count,price,p_tray_type,p_tray_count) then
      raise exception using errcode='P0409',message='Submission already exists with different sale details.';
    end if;
    return prior.id;
  end if;
  insert into public.egg_sales(sale_id,grade_id,egg_count,unit_price,tray_type,tray_count)
  values(sale,p_grade_id,p_egg_count,price,p_tray_type,p_tray_count);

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
      'totalAmount',total,'trayType',p_tray_type,'trayCount',p_tray_count));
  return sale;
end;
$$;

create function farm_private.record_customer_payment(
  p_sale_id uuid,p_paid_on date,p_amount text,p_submission_id uuid,p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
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
  if p_sale_id is null or p_paid_on is null or p_paid_on not between date '0001-01-01' and date '9999-12-31'
    or p_amount is null or char_length(p_amount)>40 or p_amount !~ '^[0-9]+([.][0-9]{1,2})?$'
    or p_amount !~ '[1-9]' or p_submission_id is null or p_request_id is null then
    raise exception using errcode='22023',message='Enter a sale, payment date and positive amount with up to two decimals.';
  end if;
  amount_paid := round(p_amount::numeric,2);

  update public.customer_sales set payment_terms=payment_terms where id=p_sale_id returning * into sale;
  if not found then raise exception using errcode='P0404',message='Customer sale not found.'; end if;
  if p_paid_on < sale.sold_on then raise exception using errcode='22023',message='Payment date must be on or after the sale date.'; end if;

  insert into public.customer_payments(sale_id,paid_on,amount,created_by,submission_id)
  values(p_sale_id,p_paid_on,amount_paid,actor,p_submission_id)
  on conflict (created_by,submission_id) do nothing returning id into payment;
  if payment is null then
    select * into strict prior from public.customer_payments where created_by=actor and submission_id=p_submission_id;
    if row(prior.sale_id,prior.paid_on,prior.amount) is distinct from row(p_sale_id,p_paid_on,amount_paid) then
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

create view farm_private.sale_payment_balances with (security_invoker = true) as
select s.id,s.customer_id,c.name as customer_name,s.sold_on,s.due_on,s.payment_terms,s.total_amount,
  coalesce(p.paid,0) as paid_amount,s.total_amount-coalesce(p.paid,0) as outstanding
from public.customer_sales s join public.customers c on c.id=s.customer_id
left join (select sale_id,sum(amount) as paid from public.customer_payments group by sale_id) p on p.sale_id=s.id;
revoke all on farm_private.sale_payment_balances from public,anon,authenticated;

create function farm_private.get_customer_open_sales(p_today date)
returns table (id uuid, customer_name text, sold_on date, due_on date, payment_terms text,
  total_amount text, paid_amount text, outstanding text, overdue boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not (public.has_permission('receivables.read') or public.has_permission('payments.create')) then
    raise exception using errcode='42501',message='Receivables or payment permission is required.';
  end if;
  return query select b.id,b.customer_name,b.sold_on,b.due_on,b.payment_terms,b.total_amount::text,
    round(b.paid_amount,2)::text,b.outstanding::text,b.due_on<p_today
  from farm_private.sale_payment_balances b where b.outstanding>0 order by b.due_on,b.id;
end;
$$;

create function farm_private.get_customer_receivable_totals(p_today date)
returns table (customer_id uuid,customer_name text,outstanding text,overdue_amount text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_permission('receivables.read') then
    raise exception using errcode='42501',message='Receivables read permission is required.';
  end if;
  return query select b.customer_id,b.customer_name,sum(b.outstanding)::text,
    round(coalesce(sum(b.outstanding) filter (where b.due_on<p_today),0),2)::text
  from farm_private.sale_payment_balances b where b.outstanding>0
  group by b.customer_id,b.customer_name order by b.customer_name,b.customer_id;
end;
$$;

create view farm_private.plastic_tray_totals with (security_invoker = true) as
with issues as (
  select s.customer_id,sum(e.tray_count) as quantity
  from public.egg_sales e join public.customer_sales s on s.id=e.sale_id
  where e.tray_type='plastic' group by s.customer_id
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
revoke all on farm_private.plastic_tray_totals from public,anon,authenticated;

create function farm_private.get_plastic_tray_balances()
returns table (customer_id uuid,customer_name text,issued text,good text,damaged text,adjustments text,outstanding text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_permission('trays.read') then
    raise exception using errcode='42501',message='Tray read permission is required.';
  end if;
  return query select t.id,t.name,t.issued::text,t.good::text,t.damaged::text,t.adjustments::text,t.outstanding::text
  from farm_private.plastic_tray_totals t where t.issued>0 order by t.name,t.id;
end;
$$;

create function farm_private.get_paper_tray_dispatches()
returns table (sale_id uuid,customer_name text,sold_on date,quantity integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_permission('trays.read') then
    raise exception using errcode='42501',message='Tray read permission is required.';
  end if;
  return query select s.id,c.name,s.sold_on,e.tray_count from public.egg_sales e
  join public.customer_sales s on s.id=e.sale_id join public.customers c on c.id=s.customer_id
  where e.tray_type='paper' and e.tray_count>0 order by s.sold_on desc,s.id limit 50;
end;
$$;

create function farm_private.record_plastic_tray_activity(
  p_customer_id uuid,p_recorded_on date,p_kind text,p_quantity integer,p_submission_id uuid,p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  activity uuid;
  prior public.plastic_tray_activity;
begin
  if actor is null or not public.has_permission('trays.create') then
    raise exception using errcode='42501',message='Tray recording permission is required.';
  end if;
  if p_kind='adjustment' and not exists (
    select 1 from public.profiles p where p.id=actor and public.is_active_authoritative_admin(p.id,p.is_active)
  ) then raise exception using errcode='42501',message='Tray adjustments require system administrator access.'; end if;

  if p_customer_id is null or p_recorded_on is null or p_recorded_on not between date '0001-01-01' and date '9999-12-31'
    or p_kind is null or p_kind not in ('good','damaged','adjustment') or p_quantity is null or p_quantity<=0
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode='22023',message='Enter a customer, date, return type and positive tray quantity.';
  end if;

  update public.customers set name=name where id=p_customer_id;
  if not found then raise exception using errcode='P0404',message='Customer not found.'; end if;
  insert into public.plastic_tray_activity(customer_id,recorded_on,kind,quantity,created_by,submission_id)
  values(p_customer_id,p_recorded_on,p_kind,p_quantity,actor,p_submission_id)
  on conflict (created_by,submission_id) do nothing returning id into activity;
  if activity is null then
    select * into strict prior from public.plastic_tray_activity where created_by=actor and submission_id=p_submission_id;
    if row(prior.customer_id,prior.recorded_on,prior.kind,prior.quantity)
      is distinct from row(p_customer_id,p_recorded_on,p_kind,p_quantity) then
      raise exception using errcode='P0409',message='Submission already exists with different tray details.';
    end if;
    return prior.id;
  end if;
  if exists (select 1 from farm_private.plastic_tray_totals t where t.id=p_customer_id and t.outstanding<0) then
    raise exception using errcode='P0409',message='This exceeds the customer’s outstanding plastic trays.';
  end if;
  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
  values(actor,'plastic_tray.activity.recorded','plastic_tray_activity',activity::text,p_request_id,
    jsonb_build_object('customerId',p_customer_id,'kind',p_kind,'quantity',p_quantity));
  return activity;
end;
$$;

create function farm_private.record_paper_tray_purchase(
  p_supplier_id uuid,p_purchased_on date,p_quantity integer,p_cost text,p_submission_id uuid,p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  cost numeric;
  purchase uuid;
  prior public.paper_tray_purchases;
begin
  if actor is null or not public.has_permission('purchases.create') then
    raise exception using errcode='42501',message='Purchase recording permission is required.';
  end if;
  if p_supplier_id is null or p_purchased_on is null or p_purchased_on not between date '0001-01-01' and date '9999-12-31'
    or p_quantity is null or p_quantity<=0 or p_cost is null or char_length(p_cost)>40 or p_cost !~ '^[0-9]+([.][0-9]+)?$'
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode='22023',message='Enter a supplier, purchase date, quantity and cost.';
  end if;
  cost := p_cost::numeric;
  insert into public.paper_tray_purchases(supplier_id,purchased_on,quantity,purchase_cost,created_by,submission_id)
  values(p_supplier_id,p_purchased_on,p_quantity,cost,actor,p_submission_id)
  on conflict (created_by,submission_id) do nothing returning id into purchase;
  if purchase is null then
    select * into strict prior from public.paper_tray_purchases where created_by=actor and submission_id=p_submission_id;
    if row(prior.supplier_id,prior.purchased_on,prior.quantity,prior.purchase_cost)
      is distinct from row(p_supplier_id,p_purchased_on,p_quantity,cost) then
      raise exception using errcode='P0409',message='Submission already exists with different purchase details.';
    end if;
    return prior.id;
  end if;
  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
  values(actor,'paper_tray.purchase.recorded','paper_tray_purchase',purchase::text,p_request_id,
    jsonb_build_object('supplierId',p_supplier_id,'quantity',p_quantity,'purchaseCost',cost));
  return purchase;
exception when foreign_key_violation then
  raise exception using errcode='P0404',message='Supplier not found.';
end;
$$;

create function public.create_customer(p_name text,p_request_id uuid)
returns uuid
language sql security invoker set search_path = ''
return farm_private.create_customer(p_name, p_request_id);
revoke all on function farm_private.create_customer(text, uuid), public.create_customer(text, uuid) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.create_customer(text, uuid), public.create_customer(text, uuid) to authenticated;

create function public.record_egg_sale(
  p_customer_id uuid,p_grade_id uuid,p_sold_on date,p_due_on date,p_terms text,p_egg_count integer,
  p_unit_price text,p_tray_type text,p_tray_count integer,p_submission_id uuid,p_request_id uuid
)
returns uuid
language sql security invoker set search_path = ''
return farm_private.record_egg_sale(p_customer_id, p_grade_id, p_sold_on, p_due_on, p_terms, p_egg_count, p_unit_price, p_tray_type, p_tray_count, p_submission_id, p_request_id);
revoke all on function farm_private.record_egg_sale(uuid, uuid, date, date, text, integer, text, text, integer, uuid, uuid), public.record_egg_sale(uuid, uuid, date, date, text, integer, text, text, integer, uuid, uuid) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.record_egg_sale(uuid, uuid, date, date, text, integer, text, text, integer, uuid, uuid), public.record_egg_sale(uuid, uuid, date, date, text, integer, text, text, integer, uuid, uuid) to authenticated;

create function public.record_customer_payment(
  p_sale_id uuid,p_paid_on date,p_amount text,p_submission_id uuid,p_request_id uuid
)
returns uuid
language sql security invoker set search_path = ''
return farm_private.record_customer_payment(p_sale_id, p_paid_on, p_amount, p_submission_id, p_request_id);
revoke all on function farm_private.record_customer_payment(uuid, date, text, uuid, uuid), public.record_customer_payment(uuid, date, text, uuid, uuid) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.record_customer_payment(uuid, date, text, uuid, uuid), public.record_customer_payment(uuid, date, text, uuid, uuid) to authenticated;

create function public.get_customer_open_sales(p_today date)
returns table (id uuid, customer_name text, sold_on date, due_on date, payment_terms text,
  total_amount text, paid_amount text, outstanding text, overdue boolean)
language sql stable security invoker set search_path = ''
as $$ select * from farm_private.get_customer_open_sales(p_today); $$;
revoke all on function farm_private.get_customer_open_sales(date), public.get_customer_open_sales(date) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.get_customer_open_sales(date), public.get_customer_open_sales(date) to authenticated;

create function public.get_customer_receivable_totals(p_today date)
returns table (customer_id uuid,customer_name text,outstanding text,overdue_amount text)
language sql stable security invoker set search_path = ''
as $$ select * from farm_private.get_customer_receivable_totals(p_today); $$;
revoke all on function farm_private.get_customer_receivable_totals(date), public.get_customer_receivable_totals(date) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.get_customer_receivable_totals(date), public.get_customer_receivable_totals(date) to authenticated;

create function public.get_plastic_tray_balances()
returns table (customer_id uuid,customer_name text,issued text,good text,damaged text,adjustments text,outstanding text)
language sql stable security invoker set search_path = ''
as $$ select * from farm_private.get_plastic_tray_balances(); $$;
revoke all on function farm_private.get_plastic_tray_balances(), public.get_plastic_tray_balances() from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.get_plastic_tray_balances(), public.get_plastic_tray_balances() to authenticated;

create function public.get_paper_tray_dispatches()
returns table (sale_id uuid,customer_name text,sold_on date,quantity integer)
language sql stable security invoker set search_path = ''
as $$ select * from farm_private.get_paper_tray_dispatches(); $$;
revoke all on function farm_private.get_paper_tray_dispatches(), public.get_paper_tray_dispatches() from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.get_paper_tray_dispatches(), public.get_paper_tray_dispatches() to authenticated;

create function public.record_plastic_tray_activity(
  p_customer_id uuid,p_recorded_on date,p_kind text,p_quantity integer,p_submission_id uuid,p_request_id uuid
)
returns uuid
language sql security invoker set search_path = ''
return farm_private.record_plastic_tray_activity(p_customer_id, p_recorded_on, p_kind, p_quantity, p_submission_id, p_request_id);
revoke all on function farm_private.record_plastic_tray_activity(uuid, date, text, integer, uuid, uuid), public.record_plastic_tray_activity(uuid, date, text, integer, uuid, uuid) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.record_plastic_tray_activity(uuid, date, text, integer, uuid, uuid), public.record_plastic_tray_activity(uuid, date, text, integer, uuid, uuid) to authenticated;

create function public.record_paper_tray_purchase(
  p_supplier_id uuid,p_purchased_on date,p_quantity integer,p_cost text,p_submission_id uuid,p_request_id uuid
)
returns uuid
language sql security invoker set search_path = ''
return farm_private.record_paper_tray_purchase(p_supplier_id, p_purchased_on, p_quantity, p_cost, p_submission_id, p_request_id);
revoke all on function farm_private.record_paper_tray_purchase(uuid, date, integer, text, uuid, uuid), public.record_paper_tray_purchase(uuid, date, integer, text, uuid, uuid) from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.record_paper_tray_purchase(uuid, date, integer, text, uuid, uuid), public.record_paper_tray_purchase(uuid, date, integer, text, uuid, uuid) to authenticated;

create function farm_private.get_egg_saleable_stock()
returns table (grade_id uuid,grade_name text,available_eggs text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not (public.has_permission('eggs.sales.create') or public.has_permission('eggs.sales.read')
      or public.has_permission('eggs.stock.read')) then
    raise exception using errcode='42501',message='Egg sale or stock permission is required.';
  end if;
  return query select g.id,g.name,coalesce(sum(b.available_eggs),0)::text from public.egg_grades g
  left join farm_private.egg_lot_balances b on b.grade_id=g.id and not b.dirty
  group by g.id,g.name order by g.name;
end;
$$;

create function public.get_egg_saleable_stock()
returns table (grade_id uuid,grade_name text,available_eggs text)
language sql stable security invoker set search_path = ''
as $$ select * from farm_private.get_egg_saleable_stock(); $$;
revoke all on function farm_private.get_egg_saleable_stock(), public.get_egg_saleable_stock() from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.get_egg_saleable_stock(), public.get_egg_saleable_stock() to authenticated;
