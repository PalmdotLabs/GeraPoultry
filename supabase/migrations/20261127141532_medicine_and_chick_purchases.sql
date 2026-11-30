create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120 and name !~ '^[[:space:]]|[[:space:]]$')
);
create unique index medicines_name_unique on public.medicines(lower(name));

create table public.medicine_purchases (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid references public.medicines(id),
  vaccine_id uuid references public.vaccines(id),
  supplier_id uuid not null references public.suppliers(id),
  purchased_on date not null check (purchased_on between date '0001-01-01' and date '9999-12-31'),
  quantity numeric check (quantity > 0 and quantity < 'Infinity'::numeric),
  purchase_cost numeric not null check (purchase_cost >= 0 and purchase_cost < 'Infinity'::numeric),
  created_by uuid not null references public.profiles(id),
  submission_id uuid not null,
  check (num_nonnulls(medicine_id,vaccine_id)=1),
  unique (created_by,submission_id)
);
create index medicine_purchases_medicine_idx on public.medicine_purchases(medicine_id) where medicine_id is not null;
create index medicine_purchases_vaccine_idx on public.medicine_purchases(vaccine_id) where vaccine_id is not null;
create index medicine_purchases_supplier_idx on public.medicine_purchases(supplier_id);
create index medicine_purchases_date_idx on public.medicine_purchases(purchased_on desc,id);

create table public.chick_purchases (
  id uuid primary key default gen_random_uuid(),
  flock_id uuid not null unique references public.flocks(id),
  supplier_id uuid not null references public.suppliers(id),
  purchased_on date not null check (purchased_on between date '0001-01-01' and date '9999-12-31'),
  purchase_cost numeric not null check (purchase_cost >= 0 and purchase_cost < 'Infinity'::numeric),
  created_by uuid not null references public.profiles(id),
  submission_id uuid not null,
  unique (created_by,submission_id)
);
create index chick_purchases_supplier_idx on public.chick_purchases(supplier_id);
create index chick_purchases_date_idx on public.chick_purchases(purchased_on desc,id);

alter table public.medicines enable row level security;
alter table public.medicine_purchases enable row level security;
alter table public.chick_purchases enable row level security;
revoke all on public.medicines,public.medicine_purchases,public.chick_purchases from public,anon,authenticated;
grant select on public.medicines to authenticated;
grant select (id,medicine_id,vaccine_id,supplier_id,purchased_on,quantity,purchase_cost)
  on public.medicine_purchases to authenticated;
grant select (id,flock_id,supplier_id,purchased_on,purchase_cost) on public.chick_purchases to authenticated;

create policy medicines_purchase_read on public.medicines for select to authenticated using ((
  select public.has_permission('purchases.read') or public.has_permission('purchases.create')
));
create policy vaccines_purchase_lookup on public.vaccines for select to authenticated using ((
  select public.has_permission('purchases.read') or public.has_permission('purchases.create')
));
create policy medicine_purchases_read on public.medicine_purchases for select to authenticated
using ((select public.has_permission('purchases.read')));
create policy chick_purchases_read on public.chick_purchases for select to authenticated
using ((select public.has_permission('purchases.read')));

create view public.medicine_purchase_history with (security_invoker = true) as
select p.id,case when p.vaccine_id is null then 'Medicine' else 'Vaccine' end as item_type,
  coalesce(m.name,v.name) as item_name,s.name as supplier_name,p.purchased_on,
  trim_scale(p.quantity)::text as quantity,p.purchase_cost::text as purchase_cost
from public.medicine_purchases p join public.suppliers s on s.id=p.supplier_id
left join public.medicines m on m.id=p.medicine_id left join public.vaccines v on v.id=p.vaccine_id;
revoke all on public.medicine_purchase_history from public,anon,authenticated;
grant select on public.medicine_purchase_history to authenticated;

create function farm_private.create_medicine(p_name text,p_request_id uuid)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  label text := btrim(p_name);
  medicine uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p where p.id=auth.uid() and public.is_active_authoritative_admin(p.id,p.is_active)
  ) then raise exception using errcode='42501',message='System administrator access is required.'; end if;
  if label is null or char_length(label) not between 1 and 120 or label ~ '^[[:space:]]|[[:space:]]$'
    or p_request_id is null then raise exception using errcode='22023',message='Enter a medicine name.'; end if;

  insert into public.medicines(name) values(label) on conflict (lower(name)) do nothing returning id into medicine;
  if medicine is null then return (select id from public.medicines where lower(name)=lower(label)); end if;
  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
  values(auth.uid(),'medicine.created','medicine',medicine::text,p_request_id,jsonb_build_object('name',label));
  return medicine;
end;
$$;

create function farm_private.record_medicine_purchase(
  p_item_id uuid,p_item_type text,p_supplier_id uuid,p_purchased_on date,p_purchase_cost text,
  p_submission_id uuid,p_request_id uuid,p_quantity text default null
)
returns uuid language plpgsql security definer set search_path=''
as $$
declare
  actor uuid := auth.uid();
  medicine uuid;
  vaccine uuid;
  quantity_value numeric;
  cost numeric;
  purchase uuid;
  prior public.medicine_purchases;
begin
  if actor is null or not public.has_permission('purchases.create') then
    raise exception using errcode='42501',message='Purchase recording permission is required.';
  end if;
  if p_item_id is null or p_item_type is null or p_item_type not in ('medicine','vaccine') or p_supplier_id is null
    or p_purchased_on is null or p_purchased_on not between date '0001-01-01' and date '9999-12-31'
    or p_purchase_cost is null or char_length(p_purchase_cost)>40 or p_purchase_cost !~ '^[0-9]+([.][0-9]+)?$'
    or (p_quantity is not null and (char_length(p_quantity)>40 or p_quantity !~ '^[0-9]+([.][0-9]+)?$' or p_quantity !~ '[1-9]'))
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode='22023',message='Enter an item, supplier, date and cost. Enter a positive quantity if applicable.';
  end if;
  medicine := case when p_item_type='medicine' then p_item_id end;
  vaccine := case when p_item_type='vaccine' then p_item_id end;
  quantity_value := p_quantity::numeric;
  cost := p_purchase_cost::numeric;

  insert into public.medicine_purchases(medicine_id,vaccine_id,supplier_id,purchased_on,quantity,purchase_cost,created_by,submission_id)
  values(medicine,vaccine,p_supplier_id,p_purchased_on,quantity_value,cost,actor,p_submission_id)
  on conflict (created_by,submission_id) do nothing returning id into purchase;
  if purchase is null then
    select * into strict prior from public.medicine_purchases where created_by=actor and submission_id=p_submission_id;
    if row(prior.medicine_id,prior.vaccine_id,prior.supplier_id,prior.purchased_on,prior.quantity,prior.purchase_cost)
      is distinct from row(medicine,vaccine,p_supplier_id,p_purchased_on,quantity_value,cost) then
      raise exception using errcode='P0409',message='Submission already exists with different purchase details.';
    end if;
    return prior.id;
  end if;
  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
  values(actor,'medicine.purchase.recorded','medicine_purchase',purchase::text,p_request_id,
    jsonb_build_object('itemId',p_item_id,'itemType',p_item_type,'supplierId',p_supplier_id,'purchaseCost',cost,'quantity',quantity_value));
  return purchase;
exception when foreign_key_violation then
  raise exception using errcode='P0404',message='Medicine, vaccine or supplier not found.';
end;
$$;

-- Used by both the purchase screen and the atomic flock registration path.
create function farm_private.insert_chick_purchase(
  p_flock_id uuid,p_supplier_id uuid,p_purchased_on date,p_purchase_cost text,p_submission_id uuid,p_request_id uuid
)
returns uuid language plpgsql security invoker set search_path=''
as $$
declare
  actor uuid := auth.uid();
  cost numeric;
  purchase uuid;
  prior public.chick_purchases;
begin
  if actor is null or not public.has_permission('purchases.create') then
    raise exception using errcode='42501',message='Purchase recording permission is required.';
  end if;
  if p_flock_id is null or p_supplier_id is null or p_purchased_on is null
    or p_purchased_on not between date '0001-01-01' and date '9999-12-31'
    or p_purchase_cost is null or char_length(p_purchase_cost)>40 or p_purchase_cost !~ '^[0-9]+([.][0-9]+)?$'
    or p_submission_id is null or p_request_id is null then
    raise exception using errcode='22023',message='Enter a flock, supplier, purchase date and cost.';
  end if;
  cost := p_purchase_cost::numeric;
  insert into public.chick_purchases(flock_id,supplier_id,purchased_on,purchase_cost,created_by,submission_id)
  values(p_flock_id,p_supplier_id,p_purchased_on,cost,actor,p_submission_id)
  on conflict do nothing returning id into purchase;
  if purchase is null then
    select * into prior from public.chick_purchases where created_by=actor and submission_id=p_submission_id;
    if not found then raise exception using errcode='P0409',message='A purchase is already linked to this flock arrival.'; end if;
    if row(prior.flock_id,prior.supplier_id,prior.purchased_on,prior.purchase_cost)
      is distinct from row(p_flock_id,p_supplier_id,p_purchased_on,cost) then
      raise exception using errcode='P0409',message='Submission already exists with different purchase details.';
    end if;
    return prior.id;
  end if;
  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
  values(actor,'chick.purchase.recorded','chick_purchase',purchase::text,p_request_id,
    jsonb_build_object('flockId',p_flock_id,'supplierId',p_supplier_id,'purchaseCost',cost));
  return purchase;
exception when foreign_key_violation then
  raise exception using errcode='P0404',message='Flock or supplier not found.';
end;
$$;
revoke all on function farm_private.insert_chick_purchase(uuid,uuid,date,text,uuid,uuid) from public,anon,authenticated;

create function farm_private.record_chick_purchase(
  p_flock_id uuid,p_supplier_id uuid,p_purchased_on date,p_purchase_cost text,p_submission_id uuid,p_request_id uuid
)
returns uuid language plpgsql security definer set search_path=''
as $$
begin
  if auth.uid() is null or not public.has_permission('flocks.read') then
    raise exception using errcode='42501',message='Flock read permission is required to link an existing flock.';
  end if;
  return farm_private.insert_chick_purchase(p_flock_id,p_supplier_id,p_purchased_on,p_purchase_cost,p_submission_id,p_request_id);
end;
$$;

create function farm_private.register_flock_with_purchase(
  p_batch_code text,p_breed_id uuid,p_arrival_date date,p_age_at_arrival integer,p_age_unit text,p_birds_housed integer,
  p_placements jsonb,p_supplier_id uuid,p_purchased_on date,p_purchase_cost text,p_submission_id uuid,p_request_id uuid
)
returns uuid language plpgsql security definer set search_path=''
as $$
declare flock uuid;
begin
  if auth.uid() is null or not public.has_permission('purchases.create') then
    raise exception using errcode='42501',message='Purchase recording permission is required.';
  end if;
  flock := farm_private.register_flock(p_batch_code,p_breed_id,p_arrival_date,p_age_at_arrival,p_age_unit,
    p_birds_housed,p_placements,p_submission_id,p_request_id);
  perform farm_private.insert_chick_purchase(flock,p_supplier_id,p_purchased_on,p_purchase_cost,p_submission_id,p_request_id);
  return flock;
end;
$$;

create function farm_private.get_chick_purchase_history()
returns table (id uuid,flock_id uuid,batch_code text,birds_housed integer,supplier_name text,purchased_on date,purchase_cost text)
language plpgsql stable security definer set search_path=''
as $$
begin
  if auth.uid() is null or not public.has_permission('purchases.read') then
    raise exception using errcode='42501',message='Purchase read permission is required.';
  end if;
  return query select p.id,f.id,f.batch_code,f.birds_housed,s.name,p.purchased_on,p.purchase_cost::text
  from public.chick_purchases p join public.flocks f on f.id=p.flock_id
  join public.suppliers s on s.id=p.supplier_id order by p.purchased_on desc,p.id limit 50;
end;
$$;

create function farm_private.get_unpurchased_flock_arrivals()
returns table (id uuid,batch_code text,birds_housed integer)
language plpgsql stable security definer set search_path=''
as $$
begin
  if auth.uid() is null or not (public.has_permission('purchases.create') and public.has_permission('flocks.read')) then
    raise exception using errcode='42501',message='Purchase recording and flock read permissions are required.';
  end if;
  return query select f.id,f.batch_code,f.birds_housed from public.flocks f
  where not exists (select 1 from public.chick_purchases p where p.flock_id=f.id)
  order by f.arrival_date desc,f.id;
end;
$$;

create function public.create_medicine(p_name text,p_request_id uuid)
returns uuid
language sql security invoker set search_path=''
return farm_private.create_medicine(p_name, p_request_id);
revoke all on function farm_private.create_medicine(text, uuid),public.create_medicine(text, uuid)
from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.create_medicine(text, uuid),public.create_medicine(text, uuid) to authenticated;

create function public.record_medicine_purchase(
  p_item_id uuid,p_item_type text,p_supplier_id uuid,p_purchased_on date,p_purchase_cost text,
  p_submission_id uuid,p_request_id uuid,p_quantity text default null
)
returns uuid
language sql security invoker set search_path=''
return farm_private.record_medicine_purchase(p_item_id, p_item_type, p_supplier_id, p_purchased_on, p_purchase_cost, p_submission_id, p_request_id, p_quantity);
revoke all on function farm_private.record_medicine_purchase(uuid, text, uuid, date, text, uuid, uuid, text),public.record_medicine_purchase(uuid, text, uuid, date, text, uuid, uuid, text)
from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.record_medicine_purchase(uuid, text, uuid, date, text, uuid, uuid, text),public.record_medicine_purchase(uuid, text, uuid, date, text, uuid, uuid, text) to authenticated;

create function public.record_chick_purchase(
  p_flock_id uuid,p_supplier_id uuid,p_purchased_on date,p_purchase_cost text,p_submission_id uuid,p_request_id uuid
)
returns uuid
language sql security invoker set search_path=''
return farm_private.record_chick_purchase(p_flock_id, p_supplier_id, p_purchased_on, p_purchase_cost, p_submission_id, p_request_id);
revoke all on function farm_private.record_chick_purchase(uuid, uuid, date, text, uuid, uuid),public.record_chick_purchase(uuid, uuid, date, text, uuid, uuid)
from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.record_chick_purchase(uuid, uuid, date, text, uuid, uuid),public.record_chick_purchase(uuid, uuid, date, text, uuid, uuid) to authenticated;

create function public.register_flock_with_purchase(
  p_batch_code text,p_breed_id uuid,p_arrival_date date,p_age_at_arrival integer,p_age_unit text,p_birds_housed integer,
  p_placements jsonb,p_supplier_id uuid,p_purchased_on date,p_purchase_cost text,p_submission_id uuid,p_request_id uuid
)
returns uuid
language sql security invoker set search_path=''
return farm_private.register_flock_with_purchase(p_batch_code, p_breed_id, p_arrival_date, p_age_at_arrival, p_age_unit, p_birds_housed, p_placements, p_supplier_id, p_purchased_on, p_purchase_cost, p_submission_id, p_request_id);
revoke all on function farm_private.register_flock_with_purchase(text, uuid, date, integer, text, integer, jsonb, uuid, date, text, uuid, uuid),public.register_flock_with_purchase(text, uuid, date, integer, text, integer, jsonb, uuid, date, text, uuid, uuid)
from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.register_flock_with_purchase(text, uuid, date, integer, text, integer, jsonb, uuid, date, text, uuid, uuid),public.register_flock_with_purchase(text, uuid, date, integer, text, integer, jsonb, uuid, date, text, uuid, uuid) to authenticated;

create function public.get_chick_purchase_history()
returns table (id uuid,flock_id uuid,batch_code text,birds_housed integer,supplier_name text,purchased_on date,purchase_cost text)
language sql stable security invoker set search_path=''
as $$ select * from farm_private.get_chick_purchase_history(); $$;
revoke all on function farm_private.get_chick_purchase_history(),public.get_chick_purchase_history()
from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.get_chick_purchase_history(),public.get_chick_purchase_history() to authenticated;

create function public.get_unpurchased_flock_arrivals()
returns table (id uuid,batch_code text,birds_housed integer)
language sql stable security invoker set search_path=''
as $$ select * from farm_private.get_unpurchased_flock_arrivals(); $$;
revoke all on function farm_private.get_unpurchased_flock_arrivals(),public.get_unpurchased_flock_arrivals()
from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.get_unpurchased_flock_arrivals(),public.get_unpurchased_flock_arrivals() to authenticated;
