insert into public.permissions (code, name, description) values
  ('feed.distribution.create', 'Move finished feed', 'Post feed transfers to sheds and unused feed returns.'),
  ('feed.distribution.read', 'Read feed distribution', 'View mill stock and shed feed movements.'),
  ('feed.sales.create', 'Record feed sales', 'Sell finished feed from mill stock.'),
  ('feed.sales.read', 'Read feed sales', 'View external feed sales.');

insert into public.role_permissions (role_id, permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code='admin' and r.is_system and p.code in (
  'feed.distribution.create','feed.distribution.read','feed.sales.create','feed.sales.read'
);

create table public.feed_shed_movements (
  id uuid primary key default gen_random_uuid(),
  formula_id uuid not null references public.feed_formulas(id),
  shed_id uuid not null references public.sheds(id),
  moved_on date not null check (moved_on between date '0001-01-01' and date '9999-12-31'),
  direction text not null check (direction in ('transfer','return')),
  quantity_kg numeric not null check (quantity_kg > 0 and quantity_kg < 'Infinity'::numeric),
  created_by uuid not null references public.profiles(id),
  submission_id uuid not null,
  unique (created_by,submission_id)
);
create index feed_shed_movements_formula_shed_idx on public.feed_shed_movements(formula_id,shed_id);
create index feed_shed_movements_shed_idx on public.feed_shed_movements(shed_id);
create index feed_shed_movements_date_idx on public.feed_shed_movements(moved_on desc,id);

create table public.feed_sales (
  sale_id uuid primary key references public.customer_sales(id),
  formula_id uuid not null references public.feed_formulas(id),
  quantity_kg numeric not null check (quantity_kg > 0 and quantity_kg < 'Infinity'::numeric),
  unit_price numeric not null check (unit_price > 0 and unit_price < 'Infinity'::numeric)
);
create index feed_sales_formula_idx on public.feed_sales(formula_id);

alter table public.feed_shed_movements enable row level security;
alter table public.feed_sales enable row level security;
revoke all on public.feed_shed_movements,public.feed_sales from public,anon,authenticated;
grant select (id,formula_id,shed_id,moved_on,direction,quantity_kg) on public.feed_shed_movements to authenticated;
grant select on public.feed_sales to authenticated;
create policy feed_shed_movements_read on public.feed_shed_movements for select to authenticated
using ((select public.has_permission('feed.distribution.read')));
create policy feed_sales_read on public.feed_sales for select to authenticated using ((select public.has_permission('feed.sales.read')));
create policy feed_formulas_distribution on public.feed_formulas for select to authenticated using ((
  select public.has_permission('feed.distribution.create') or public.has_permission('feed.distribution.read')
    or public.has_permission('feed.sales.create') or public.has_permission('feed.sales.read')
));
create policy sheds_feed_distribution on public.sheds for select to authenticated using ((
  select public.has_permission('feed.distribution.create') or public.has_permission('feed.distribution.read')
));
create policy customers_feed_sales on public.customers for select to authenticated using ((
  select public.has_permission('feed.sales.create') or public.has_permission('feed.sales.read')
));
alter policy customer_sales_read on public.customer_sales using (
  (select public.has_permission('receivables.read'))
  or ((select public.has_permission('eggs.sales.read')) and exists (
    select 1 from public.egg_sales e where e.sale_id=customer_sales.id
  ))
);
create policy customer_sales_feed_read on public.customer_sales for select to authenticated
using ((select public.has_permission('feed.sales.read')) and exists (
  select 1 from public.feed_sales s where s.sale_id=customer_sales.id
));

create view farm_private.feed_shed_balances with (security_invoker = true) as
select formula_id,shed_id,
  coalesce(sum(quantity_kg) filter (where direction='transfer'),0) as transferred_kg,
  coalesce(sum(quantity_kg) filter (where direction='return'),0) as returned_kg
from public.feed_shed_movements group by formula_id,shed_id;

create view farm_private.feed_mill_balances with (security_invoker = true) as
with production as (
  select v.formula_id,sum(b.produced_kg) as quantity_kg
  from public.feed_batches b join public.feed_formula_versions v on v.id=b.formula_version_id group by v.formula_id
), movement as (
  select formula_id,sum(transferred_kg-returned_kg) as quantity_kg from farm_private.feed_shed_balances group by formula_id
), sales as (
  select formula_id,sum(quantity_kg) as quantity_kg from public.feed_sales group by formula_id
)
select f.id,f.name,
  p.quantity_kg-coalesce(m.quantity_kg,0)-coalesce(s.quantity_kg,0) as quantity_kg
from production p join public.feed_formulas f on f.id=p.formula_id
left join movement m on m.formula_id=f.id left join sales s on s.formula_id=f.id;

revoke all on farm_private.feed_shed_balances,farm_private.feed_mill_balances from public,anon,authenticated;
grant select on farm_private.feed_shed_balances to authenticated;

create function farm_private.get_finished_feed_stock()
returns table (id uuid,name text,quantity_kg text)
language sql stable security definer set search_path=''
as $$
  select b.id,b.name,trim_scale(b.quantity_kg)::text
  from farm_private.feed_mill_balances b
  where (select auth.uid()) is not null and (
    select public.has_permission('feed.production.read') or public.has_permission('feed.distribution.create')
      or public.has_permission('feed.distribution.read') or public.has_permission('feed.sales.create')
      or public.has_permission('feed.sales.read')
  );
$$;
revoke all on function farm_private.get_finished_feed_stock() from public,anon,authenticated;
grant execute on function farm_private.get_finished_feed_stock() to authenticated;

create or replace view public.finished_feed_stock with (security_invoker = true) as
select * from farm_private.get_finished_feed_stock();

create view public.feed_shed_history with (security_invoker = true) as
select m.id,m.moved_on,m.direction,s.name as shed_name,f.name as formula_name,trim_scale(m.quantity_kg)::text as quantity_kg
from public.feed_shed_movements m join public.sheds s on s.id=m.shed_id join public.feed_formulas f on f.id=m.formula_id;

create view public.feed_shed_summary with (security_invoker = true) as
select b.shed_id,b.formula_id,s.name as shed_name,f.name as formula_name,
  trim_scale(b.transferred_kg)::text as transferred_kg,trim_scale(b.returned_kg)::text as returned_kg,
  trim_scale(b.transferred_kg-b.returned_kg)::text as net_transferred_kg
from farm_private.feed_shed_balances b join public.sheds s on s.id=b.shed_id join public.feed_formulas f on f.id=b.formula_id;

create view public.feed_sale_history with (security_invoker = true) as
select s.id,c.name as customer_name,f.name as formula_name,s.sold_on,s.due_on,s.payment_terms,
  trim_scale(e.quantity_kg)::text as quantity_kg,trim_scale(e.unit_price)::text as unit_price,s.total_amount::text as total_amount
from public.feed_sales e join public.customer_sales s on s.id=e.sale_id
join public.customers c on c.id=s.customer_id join public.feed_formulas f on f.id=e.formula_id;
revoke all on public.feed_shed_history,public.feed_shed_summary,public.feed_sale_history from public,anon,authenticated;
grant select on public.feed_shed_history,public.feed_shed_summary,public.feed_sale_history to authenticated;

-- Serialize production and all changes to one formula's mill balance.
create function farm_private.serialize_finished_feed_production()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  update public.feed_formulas f set name=f.name from public.feed_formula_versions v
  where v.id=new.formula_version_id and f.id=v.formula_id;
  return new;
end;
$$;
revoke all on function farm_private.serialize_finished_feed_production() from public,anon,authenticated;
create trigger feed_batch_stock_serialize before insert on public.feed_batches
for each row execute function farm_private.serialize_finished_feed_production();

create function farm_private.record_feed_shed_movement(
  p_formula_id uuid,p_shed_id uuid,p_moved_on date,p_direction text,p_quantity_kg text,
  p_submission_id uuid,p_request_id uuid
)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  actor uuid := auth.uid();
  quantity numeric;
  balance numeric;
  movement uuid;
  previous public.feed_shed_movements;
begin
  if actor is null or not public.has_permission('feed.distribution.create') then
    raise exception using errcode='42501',message='Feed movement permission is required.';
  end if;
  if p_formula_id is null or p_shed_id is null or p_moved_on is null or p_moved_on not between date '0001-01-01' and date '9999-12-31'
    or p_direction is null or p_direction not in ('transfer','return')
    or p_quantity_kg is null or char_length(p_quantity_kg)>40 or p_quantity_kg !~ '^[0-9]+([.][0-9]+)?$' or p_quantity_kg !~ '[1-9]'
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode='22023',message='Enter a formula, shed, date and positive weight.';
  end if;
  quantity := p_quantity_kg::numeric;

  update public.feed_formulas set name=name where id=p_formula_id;
  if not found then raise exception using errcode='P0404',message='Feed formula not found.'; end if;
  select * into previous from public.feed_shed_movements where created_by=actor and submission_id=p_submission_id;
  if found then
    if row(previous.formula_id,previous.shed_id,previous.moved_on,previous.direction,previous.quantity_kg)
      is distinct from row(p_formula_id,p_shed_id,p_moved_on,p_direction,quantity) then
      raise exception using errcode='P0409',message='Submission already exists with different movement details.';
    end if;
    return previous.id;
  end if;

  if p_direction='transfer' then
    select b.quantity_kg into balance from farm_private.feed_mill_balances b where b.id=p_formula_id;
    if quantity>coalesce(balance,0) then
      raise exception using errcode='P0409',message=format('Only %s kg of this feed are available at the mill.',trim_scale(coalesce(balance,0)));
    end if;
  else
    select b.transferred_kg-b.returned_kg into balance from farm_private.feed_shed_balances b
    where b.formula_id=p_formula_id and b.shed_id=p_shed_id;
    if quantity>coalesce(balance,0) then
      raise exception using errcode='P0409',message=format('Only %s kg of this feed can be returned from this shed.',trim_scale(coalesce(balance,0)));
    end if;
  end if;
  insert into public.feed_shed_movements(formula_id,shed_id,moved_on,direction,quantity_kg,created_by,submission_id)
  values(p_formula_id,p_shed_id,p_moved_on,p_direction,quantity,actor,p_submission_id)
  on conflict (created_by,submission_id) do nothing returning id into movement;
  -- Any competing submission with the same key that did not hold this formula lock has different details.
  if movement is null then raise exception using errcode='P0409',message='Submission already exists with different movement details.'; end if;

  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
  values(actor,'feed.shed.moved','feed_shed_movement',movement::text,p_request_id,
    jsonb_build_object('formulaId',p_formula_id,'shedId',p_shed_id,'direction',p_direction,'quantityKg',quantity,'movedOn',p_moved_on));
  return movement;
exception when foreign_key_violation then
  raise exception using errcode='P0404',message='Shed not found.';
end;
$$;

create function farm_private.record_feed_sale(
  p_customer_id uuid,p_formula_id uuid,p_sold_on date,p_due_on date,p_terms text,p_quantity_kg text,
  p_unit_price text,p_submission_id uuid,p_request_id uuid
)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  actor uuid := auth.uid();
  terms text := btrim(p_terms);
  quantity numeric;
  price numeric;
  total numeric;
  balance numeric;
  sale uuid;
  prior public.customer_sales;
  prior_feed public.feed_sales;
begin
  if actor is null or not public.has_permission('feed.sales.create') then
    raise exception using errcode='42501',message='Feed sale permission is required.';
  end if;
  if p_customer_id is null or p_formula_id is null or p_sold_on is null or p_due_on is null
    or p_sold_on not between date '0001-01-01' and date '9999-12-31' or p_due_on not between p_sold_on and date '9999-12-31'
    or terms is null or char_length(terms) not between 1 and 120 or terms ~ '^[[:space:]]|[[:space:]]$'
    or p_quantity_kg is null or char_length(p_quantity_kg)>40 or p_quantity_kg !~ '^[0-9]+([.][0-9]+)?$' or p_quantity_kg !~ '[1-9]'
    or p_unit_price is null or char_length(p_unit_price)>40 or p_unit_price !~ '^[0-9]+([.][0-9]+)?$'
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode='22023',message='Enter a customer, formula, weight, price and payment terms with a due date.';
  end if;
  quantity := p_quantity_kg::numeric;
  price := p_unit_price::numeric;
  total := round(quantity*price,2);
  if total<=0 then raise exception using errcode='22023',message='The sale total must be at least ₹0.01.'; end if;

  update public.feed_formulas set name=name where id=p_formula_id;
  if not found then raise exception using errcode='P0404',message='Feed formula not found.'; end if;
  if not exists (select 1 from public.customers where id=p_customer_id) then
    raise exception using errcode='P0404',message='Customer not found.';
  end if;

  insert into public.customer_sales(customer_id,sold_on,due_on,payment_terms,total_amount,created_by,submission_id)
  values(p_customer_id,p_sold_on,p_due_on,terms,total,actor,p_submission_id)
  on conflict (created_by,submission_id) do nothing returning id into sale;
  if sale is null then
    select * into strict prior from public.customer_sales where created_by=actor and submission_id=p_submission_id;
    select * into prior_feed from public.feed_sales where sale_id=prior.id;
    if row(prior.customer_id,prior.sold_on,prior.due_on,prior.payment_terms,
      prior_feed.formula_id,prior_feed.quantity_kg,prior_feed.unit_price)
      is distinct from row(p_customer_id,p_sold_on,p_due_on,terms,p_formula_id,quantity,price) then
      raise exception using errcode='P0409',message='Submission already exists with different sale details.';
    end if;
    return prior.id;
  end if;
  select b.quantity_kg into balance from farm_private.feed_mill_balances b where b.id=p_formula_id;
  if quantity>coalesce(balance,0) then
    raise exception using errcode='P0409',message=format('Only %s kg of this feed are available at the mill.',trim_scale(coalesce(balance,0)));
  end if;
  insert into public.feed_sales(sale_id,formula_id,quantity_kg,unit_price) values(sale,p_formula_id,quantity,price);
  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
  values(actor,'feed.sale.recorded','customer_sale',sale::text,p_request_id,
    jsonb_build_object('customerId',p_customer_id,'formulaId',p_formula_id,'quantityKg',quantity,'totalAmount',total));
  return sale;
end;
$$;

create function farm_private.get_feed_open_sales(p_today date)
returns table (id uuid,customer_name text,sold_on date,due_on date,payment_terms text,
  total_amount text,paid_amount text,outstanding text,overdue boolean)
language sql stable security definer set search_path=''
as $$
  select o.* from farm_private.get_customer_open_sales(p_today) o join public.feed_sales f on f.sale_id=o.id
  order by o.due_on,o.id;
$$;

create function public.record_feed_shed_movement(
  p_formula_id uuid,p_shed_id uuid,p_moved_on date,p_direction text,p_quantity_kg text,
  p_submission_id uuid,p_request_id uuid
)
returns uuid
language sql security invoker set search_path=''
return farm_private.record_feed_shed_movement(p_formula_id, p_shed_id, p_moved_on, p_direction, p_quantity_kg, p_submission_id, p_request_id);
revoke all on function farm_private.record_feed_shed_movement(uuid, uuid, date, text, text, uuid, uuid),public.record_feed_shed_movement(uuid, uuid, date, text, text, uuid, uuid)
from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.record_feed_shed_movement(uuid, uuid, date, text, text, uuid, uuid),public.record_feed_shed_movement(uuid, uuid, date, text, text, uuid, uuid) to authenticated;

create function public.record_feed_sale(
  p_customer_id uuid,p_formula_id uuid,p_sold_on date,p_due_on date,p_terms text,p_quantity_kg text,
  p_unit_price text,p_submission_id uuid,p_request_id uuid
)
returns uuid
language sql security invoker set search_path=''
return farm_private.record_feed_sale(p_customer_id, p_formula_id, p_sold_on, p_due_on, p_terms, p_quantity_kg, p_unit_price, p_submission_id, p_request_id);
revoke all on function farm_private.record_feed_sale(uuid, uuid, date, date, text, text, text, uuid, uuid),public.record_feed_sale(uuid, uuid, date, date, text, text, text, uuid, uuid)
from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.record_feed_sale(uuid, uuid, date, date, text, text, text, uuid, uuid),public.record_feed_sale(uuid, uuid, date, date, text, text, text, uuid, uuid) to authenticated;

create function public.get_feed_open_sales(p_today date)
returns table (id uuid,customer_name text,sold_on date,due_on date,payment_terms text,
  total_amount text,paid_amount text,outstanding text,overdue boolean)
language sql stable security invoker set search_path=''
as $$ select * from farm_private.get_feed_open_sales(p_today); $$;
revoke all on function farm_private.get_feed_open_sales(date),public.get_feed_open_sales(date)
from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.get_feed_open_sales(date),public.get_feed_open_sales(date) to authenticated;
