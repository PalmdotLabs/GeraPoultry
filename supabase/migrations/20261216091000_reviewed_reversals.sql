-- Move superseded postings and their allocations to a private, append-only archive.
-- Active-ledger views and existing posting functions keep their original semantics.
create table farm_private.reversed_entries (
  kind text not null, id uuid not null, booked date not null, label text not null,
  snapshot jsonb not null, original_actor uuid not null, original_submission uuid not null,
  request_id uuid not null, reversed_at timestamptz not null default now(),
  reversed_by uuid not null, reason text not null, replacement uuid,
  primary key(kind,id), unique(kind,original_actor,original_submission)
);
create index reversed_booked on farm_private.reversed_entries(booked desc,id);
create index reversed_request on farm_private.reversed_entries(request_id);
alter table farm_private.reversed_entries enable row level security;
revoke all on farm_private.reversed_entries from public,anon,authenticated,service_role;

create function farm_private.reject_reversed_submission() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from farm_private.reversed_entries where kind=tg_table_name
    and original_actor=new.created_by and original_submission=new.submission_id) then
    raise exception using errcode='P0409',message='This submission was reversed. Check its history before posting again.';
  end if;
  return new;
end;
$$;
revoke all on function farm_private.reject_reversed_submission() from public,anon,authenticated,service_role;
do $$
declare ledger text;
begin
  foreach ledger in array array['flocks','flock_stages','vaccinations','flock_mortality','flock_movements',
    'egg_collections','egg_purchases','egg_storage_movements','customer_sales','customer_payments',
    'plastic_tray_activity','paper_tray_purchases','expenses','medicine_purchases','chick_purchases',
    'ingredient_purchases','feed_batches','feed_shed_movements'] loop
    execute format('create trigger prevent_replay after insert on public.%I for each row execute function farm_private.reject_reversed_submission()',ledger);
  end loop;
end;
$$;

-- Only these ledgers can be reviewed. Keep amounts as text across the JSON/JS boundary.
create view farm_private.postings with (security_invoker=true) as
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
union all select 'customer_payments',r.id,r.paid_on,concat(c.name,' · ₹',r.amount,' · Sale ',s.id),to_jsonb(r),array['paid_on','amount']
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
  to_jsonb(r),array['purchased_on','quantity_kg','purchase_cost'] from public.ingredient_purchases r
  join public.feed_ingredients i on i.id=r.ingredient_id join public.suppliers s on s.id=r.supplier_id
union all select 'feed_batches',r.id,r.produced_on,concat(f.name,' v',v.version,' · ',r.produced_kg,' kg · ₹',round(r.ingredient_cost,2)),
  to_jsonb(r)||jsonb_build_object('uses',(select jsonb_agg(u order by u.ingredient_id) from farm_private.feed_ingredient_uses u where u.batch_id=r.id)),
  array['produced_on','produced_kg'] from public.feed_batches r join public.feed_formula_versions v on v.id=r.formula_version_id join public.feed_formulas f on f.id=v.formula_id
union all select 'feed_shed_movements',r.id,r.moved_on,concat(f.name,' · ',r.direction,' · ',s.name,' · ',r.quantity_kg,' kg'),
  to_jsonb(r),array['moved_on','quantity_kg'] from public.feed_shed_movements r join public.feed_formulas f on f.id=r.formula_id join public.sheds s on s.id=r.shed_id;
revoke all on farm_private.postings from public,anon,authenticated,service_role;

create function farm_private.list_postings(p_from date,p_to date,p_kind text,p_history boolean,p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  perform farm_private.require_correction_admin();
  with entries as (
    select kind,id,booked,label,null::text reason,null::timestamptz reversed_at,null::uuid replacement,null::text actor
    from farm_private.postings where not p_history and booked between p_from and p_to and (p_kind='' or kind=p_kind)
    union all
    select r.kind,r.id,r.booked,r.label,r.reason,r.reversed_at,r.replacement,p.display_name
    from farm_private.reversed_entries r left join public.profiles p on r.reversed_by=p.id
    where p_history and r.booked between p_from and p_to and (p_kind='' or r.kind=p_kind)
  )
  select jsonb_build_object('count',count(*),'entries',coalesce((select jsonb_agg(part order by booked desc,id)
    from (select * from entries order by booked desc,id limit 50 offset p_offset) part),'[]')) into result from entries;
  return result;
end;
$$;

-- Follow explicit references only. A shared formula, customer or grade is not an allocation.
create function farm_private.reversal_set(p_kind text,p_id uuid) returns setof farm_private.postings
language sql stable security invoker set search_path='' as $$
  with roots as (
    select p_kind kind,p_id id
    union all select 'flock_stages',id from public.flock_stages where p_kind='flocks' and flock_id=p_id
    union all select 'flock_movements',id from public.flock_movements where p_kind='flocks' and flock_id=p_id
    union all select 'flock_mortality',id from public.flock_mortality where p_kind='flocks' and flock_id=p_id
    union all select 'vaccinations',id from public.vaccinations where p_kind='flocks' and flock_id=p_id
    union all select 'chick_purchases',id from public.chick_purchases where p_kind='flocks' and flock_id=p_id
    union all select 'egg_collections',id from public.egg_collections where p_kind='flocks' and flock_id=p_id
  ), linked as (
    select * from roots
    union select 'egg_storage_movements',a.movement_id from farm_private.egg_storage_allocations a join roots r
      on (r.kind='egg_collections' and a.collection_id=r.id) or (r.kind='egg_purchases' and a.purchase_id=r.id)
    union select 'customer_sales',a.sale_id from farm_private.egg_sale_allocations a join roots r
      on (r.kind='egg_collections' and a.collection_id=r.id) or (r.kind='egg_purchases' and a.purchase_id=r.id)
  ), depleted as (
    -- A single send can contain multiple lots. Include recoveries against each
    -- affected facility/lot only when the remaining sends no longer cover them.
    select m.location_id,a.collection_id,a.purchase_id,a.dirty
    from farm_private.egg_storage_allocations a join public.egg_storage_movements m on m.id=a.movement_id
    where not exists(select from linked l where l.kind='egg_storage_movements' and l.id=m.id)
    group by m.location_id,a.collection_id,a.purchase_id,a.dirty having sum(a.cold_delta)<0
  ), movements as (
    select * from linked
    union select 'egg_storage_movements',m.id
    from depleted d join public.egg_storage_movements m on d.location_id=m.location_id
    join farm_private.egg_storage_allocations a on a.movement_id=m.id and a.dirty=d.dirty and a.cold_delta<0
      and (a.collection_id=d.collection_id or a.purchase_id=d.purchase_id)
  ), overdrawn as (
    select b.receipt_id,b.purchased from farm_private.egg_lot_balances b
    join farm_private.egg_storage_allocations a on (a.purchase_id=b.receipt_id and b.purchased or a.collection_id=b.receipt_id and not b.purchased)
    join movements m on m.kind='egg_storage_movements' and m.id=a.movement_id
    where not b.dirty and not a.dirty
    group by b.receipt_id,b.purchased,b.available_eggs having b.available_eggs+sum(a.cold_delta)<0
  ), sales as (
    select * from movements
    union select 'customer_sales',a.sale_id from overdrawn b join farm_private.egg_sale_allocations a
      on (a.purchase_id=b.receipt_id and b.purchased or a.collection_id=b.receipt_id and not b.purchased)
  ), cleared_customers as (
    -- Returns are pooled by customer. Only attribute them automatically when
    -- every plastic issue for that customer is in the reviewed reversal.
    select s.customer_id from public.customer_sales s join public.egg_sales e on e.sale_id=s.id
    left join sales r on r.kind='customer_sales' and r.id=s.id
    where e.plastic_tray_count>0 group by s.customer_id having count(*)=count(r.id)
  ), targets as (
    select * from sales
    union all select 'plastic_tray_activity',t.id from public.plastic_tray_activity t join cleared_customers c using(customer_id)
    union all select 'customer_payments',p.id from public.customer_payments p join sales r on r.kind='customer_sales' and r.id=p.sale_id
  )
  select p.* from targets t join farm_private.postings p using(kind,id)
$$;
revoke all on function farm_private.reversal_set(text,uuid) from public,anon,authenticated,service_role;

create function farm_private.review_posting(p_kind text,p_id uuid) returns jsonb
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
  return result;
end;
$$;

-- Reuse the original validators and stock writers for the replacement. Identifiers, ownership,
-- allocation details, computed totals and correction history are never accepted from the form.
create function farm_private.repost(k text,r jsonb,request uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare sub uuid:=gen_random_uuid(); replacement uuid;
begin
  case k
  when 'customer_sales' then
    if r ? 'grade_id' then
      return public.record_egg_sale_with_trays((r->>'customer_id')::uuid,(r->>'grade_id')::uuid,(r->>'sold_on')::date,
        (r->>'due_on')::date,r->>'payment_terms',(r->>'egg_count')::int,r->>'unit_price',
        (r->>'plastic_tray_count')::int,(r->>'paper_tray_count')::int,sub,request);
    end if;
    return public.record_feed_sale((r->>'customer_id')::uuid,(r->>'formula_id')::uuid,(r->>'sold_on')::date,
      (r->>'due_on')::date,r->>'payment_terms',r->>'quantity_kg',r->>'unit_price',sub,request);
  when 'customer_payments' then
    return public.record_customer_payment((r->>'sale_id')::uuid,(r->>'paid_on')::date,r->>'amount',sub,request);
  when 'plastic_tray_activity' then
    return public.record_plastic_tray_activity((r->>'customer_id')::uuid,(r->>'recorded_on')::date,r->>'kind',(r->>'quantity')::int,sub,request);
  when 'paper_tray_purchases' then
    return public.record_paper_tray_purchase((r->>'supplier_id')::uuid,(r->>'purchased_on')::date,(r->>'quantity')::int,r->>'purchase_cost',sub,request);
  when 'egg_purchases' then
    return public.record_egg_purchase((r->>'grade_id')::uuid,r->>'source_name',(r->>'purchased_on')::date,(r->>'egg_count')::int,r->>'purchase_cost',sub,request);
  when 'egg_storage_movements' then
    return public.record_egg_storage_movement((r->>'grade_id')::uuid,(r->>'moved_on')::date,r->>'direction',(r->>'egg_count')::int,
      (r->>'dirty_only')::boolean,sub,request,(r->>'location_id')::uuid);
  when 'egg_collections' then
    return public.record_egg_collection((r->>'collection_date')::date,(r->>'shed_id')::uuid,r->>'shift',(r->>'grade_id')::uuid,
      (r->>'good_egg_count')::int,(r->>'cracked_egg_count')::int,(r->>'dirty_egg_count')::int,sub,request,(r->>'flock_id')::uuid);
  when 'flocks' then
    return public.register_flock(r->>'batch_code',(r->>'breed_id')::uuid,(r->>'arrival_date')::date,
      (r->>'age_at_arrival')::int,r->>'age_unit',(r->>'birds_housed')::int,
      (select jsonb_agg(jsonb_build_object('shedId',p->>'shed_id','birdCount',(p->>'bird_count')::int))
       from jsonb_array_elements(r->'placements') p where (p->>'bird_count')::int>0),sub,request);
  when 'flock_stages' then
    replacement:=public.record_flock_stage((r->>'flock_id')::uuid,r->>'stage',sub,request);
    update public.flock_stages set recorded_at=(r->>'recorded_at')::timestamptz where id=replacement;
    return replacement;
  when 'vaccinations' then
    return public.record_vaccination((r->>'vaccine_id')::uuid,(r->>'vaccination_date')::date,sub,request,
      (r->>'flock_id')::uuid,(r->>'shed_id')::uuid,(r->>'schedule_id')::uuid,nullif(r->>'remarks',''));
  when 'flock_movements' then
    return public.record_flock_movement((r->>'flock_id')::uuid,(r->>'source_shed_id')::uuid,(r->>'destination_shed_id')::uuid,
      (r->>'movement_date')::date,(r->>'bird_count')::int,sub,request);
  when 'flock_mortality' then
    return public.record_flock_mortality((r->>'flock_id')::uuid,(r->>'shed_id')::uuid,(r->>'recorded_date')::date,
      (r->>'bird_count')::int,nullif(r->>'remarks',''),sub,request);
  when 'expenses' then
    return public.record_expense((r->>'category_id')::uuid,r->>'amount',(r->>'expense_date')::date,r->>'payment_method',sub,request,nullif(r->>'remarks',''));
  when 'medicine_purchases' then
    return public.record_medicine_purchase(coalesce(r->>'medicine_id',r->>'vaccine_id')::uuid,
      case when r->>'medicine_id' is null then 'vaccine' else 'medicine' end,(r->>'supplier_id')::uuid,
      (r->>'purchased_on')::date,r->>'purchase_cost',sub,request,nullif(r->>'quantity',''));
  when 'chick_purchases' then
    return public.record_chick_purchase((r->>'flock_id')::uuid,(r->>'supplier_id')::uuid,(r->>'purchased_on')::date,r->>'purchase_cost',sub,request);
  when 'ingredient_purchases' then
    return public.record_ingredient_purchase((r->>'ingredient_id')::uuid,(r->>'supplier_id')::uuid,(r->>'purchased_on')::date,
      r->>'quantity_kg',r->>'purchase_cost',sub,request);
  when 'feed_batches' then
    return public.record_feed_batch((r->>'formula_version_id')::uuid,(r->>'produced_on')::date,r->>'produced_kg',sub,request);
  when 'feed_shed_movements' then
    return public.record_feed_shed_movement((r->>'formula_id')::uuid,(r->>'shed_id')::uuid,(r->>'moved_on')::date,r->>'direction',r->>'quantity_kg',sub,request);
  else raise invalid_parameter_value;
  end case;
end;
$$;
revoke all on function farm_private.repost(text,jsonb,uuid) from public,anon,authenticated,service_role;

create function farm_private.check_reversal_balances() returns void
language plpgsql security invoker set search_path='' as $$
begin
  if exists(select from farm_private.plastic_tray_totals where outstanding<0) then
    raise exception using errcode='P0409',message='Review plastic returns and adjustments first. They would exceed trays issued.';
  end if;
  if exists(select from farm_private.egg_lot_balances where available_eggs<0)
    or exists(select from farm_private.egg_storage_allocations a join public.egg_storage_movements m on a.movement_id=m.id
      group by m.location_id,a.collection_id,a.purchase_id,a.dirty having sum(a.cold_delta)<0) then
    raise exception using errcode='P0409',message='This would overdraw an egg receipt or facility. Review later storage movements and sales.';
  end if;
  if exists(select from farm_private.feed_shed_balances where returned_kg>transferred_kg)
    or exists(select from (
      select v.formula_id,b.produced_kg delta from public.feed_batches b join public.feed_formula_versions v on v.id=b.formula_version_id
      union all select formula_id,returned_kg-transferred_kg from farm_private.feed_shed_balances
      union all select formula_id,-quantity_kg from public.feed_sales
    ) movements group by formula_id having sum(delta)<0) then
    raise exception using errcode='P0409',message='This would overdraw mill or shed feed. Review transfers, returns and sales.';
  end if;
  if exists(select from public.feed_ingredients i cross join lateral farm_private.ingredient_balance(i.id) b
    where b.quantity<0 or b.value<0 or (b.quantity=0 and b.value<>0)) then
    raise exception using errcode='P0409',message='This receipt is needed for posted feed batches. Review production first.';
  end if;
end;
$$;
revoke all on function farm_private.check_reversal_balances() from public,anon,authenticated,service_role;

create function farm_private.change_posting(p_kind text,p_id uuid,p_token text,p_fields jsonb,p_reason text,p_request uuid)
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
    public.feed_batches,public.feed_shed_movements in share row exclusive mode nowait;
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

create function public.change_posting(p_kind text,p_id uuid,p_token text,p_fields jsonb,p_reason text,p_request uuid)
returns uuid language sql security invoker set search_path=''
return farm_private.change_posting(p_kind,p_id,p_token,p_fields,p_reason,p_request);
create function public.review_posting(p_kind text,p_id uuid)
returns jsonb language sql stable security invoker set search_path=''
return farm_private.review_posting(p_kind,p_id);
create function public.list_postings(p_from date,p_to date,p_kind text,p_history boolean,p_offset integer)
returns jsonb language sql stable security invoker set search_path=''
return farm_private.list_postings(p_from,p_to,p_kind,p_history,p_offset);
revoke all on function farm_private.change_posting(text,uuid,text,jsonb,text,uuid),public.change_posting(text,uuid,text,jsonb,text,uuid),
  farm_private.review_posting(text,uuid),public.review_posting(text,uuid),
  farm_private.list_postings(date,date,text,boolean,integer),public.list_postings(date,date,text,boolean,integer)
  from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.change_posting(text,uuid,text,jsonb,text,uuid),public.change_posting(text,uuid,text,jsonb,text,uuid),
  farm_private.review_posting(text,uuid),public.review_posting(text,uuid),
  farm_private.list_postings(date,date,text,boolean,integer),public.list_postings(date,date,text,boolean,integer)
  to authenticated;
