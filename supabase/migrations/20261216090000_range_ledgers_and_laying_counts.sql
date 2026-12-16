-- Record observations separately from current placement balances. An absent count is never inferred.
create table farm_private.laying_counts (
  flock_id uuid not null,
  shed_id uuid not null,
  observed_on date not null,
  hens integer check (hens >= 0),
  revision integer not null,
  primary key(flock_id,shed_id,observed_on),
  foreign key(flock_id,shed_id) references public.flock_placements(flock_id,shed_id)
);
alter table farm_private.laying_counts enable row level security;
revoke all on farm_private.laying_counts from public,anon,authenticated,service_role;

create function farm_private.require_correction_admin() returns void
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select 1 from public.profiles p where p.id=auth.uid()
      and public.is_active_authoritative_admin(p.id,p.is_active)) then
    raise exception using errcode='42501',message='System administrator access required.';
  end if;
end;
$$;
revoke all on function farm_private.require_correction_admin() from public,anon,authenticated,service_role;

create function farm_private.save_laying_count(p_flock uuid,p_shed uuid,p_date date,p_hens integer,
  p_revision integer,p_reason text,p_request uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare previous farm_private.laying_counts;
begin
  perform farm_private.require_correction_admin();
  if p_date is null or p_date not between date '0001-01-01' and date '9999-12-31'
    or p_hens<0 or p_request is null or p_revision is null
    or (p_revision>0 and nullif(btrim(p_reason),'') is null) or length(p_reason)>500 then
    raise exception using errcode='22023',message='Check the date, count and correction reason.';
  end if;
  perform 1 from public.flock_placements fp join public.flocks f on fp.flock_id=f.id
    where fp.flock_id=p_flock and fp.shed_id=p_shed and f.arrival_date<=p_date for update of fp;
  if not found then raise exception using errcode='22023',message='Choose an existing placement on or after arrival.'; end if;
  select * into previous from farm_private.laying_counts where flock_id=p_flock and shed_id=p_shed and observed_on=p_date;
  if coalesce(previous.revision,0)<>p_revision or previous.hens is not distinct from p_hens then
    raise exception using errcode='P0409',message='Count unchanged or already edited. Reload to review.';
  end if;
  insert into farm_private.laying_counts values(p_flock,p_shed,p_date,p_hens,p_revision+1)
    on conflict(flock_id,shed_id,observed_on) do update set hens=excluded.hens,revision=excluded.revision;
  insert into public.audit_events(actor_id,action,target_type,target_id,request_id,metadata)
    values(auth.uid(),'laying.count.saved','flock',p_flock::text,p_request,
      jsonb_build_object('shedId',p_shed,'date',p_date,'before',previous.hens,'after',p_hens,'reason',p_reason,'revision',p_revision+1));
  return p_revision+1;
end;
$$;
create function public.save_laying_count(p_flock uuid,p_shed uuid,p_date date,p_hens integer,
  p_revision integer,p_reason text,p_request uuid) returns integer
language sql security invoker set search_path=''
return farm_private.save_laying_count(p_flock,p_shed,p_date,p_hens,p_revision,p_reason,p_request);

create function farm_private.lay_report(p_flock uuid,p_shed uuid,p_from date,p_to date,p_offset integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare choices jsonb; arrival date; result jsonb;
begin
  if auth.uid() is null or not (public.has_permission('flocks.read') and public.has_permission('eggs.collection.read')
    and public.has_permission('farm.setup.read')) then raise insufficient_privilege; end if;
  if p_from is null or p_to is null or p_from>p_to or p_offset is null or p_offset<0
    or p_from<date '0001-01-01' or p_to>date '9999-12-31' then raise invalid_parameter_value; end if;
  select coalesce(jsonb_agg(jsonb_build_object('flock',f.id,'shed',s.id,'label',f.batch_code||' · '||s.name)
    order by f.batch_code,s.name),'[]') into choices
    from public.flock_placements fp join public.flocks f on fp.flock_id=f.id join public.sheds s on s.id=fp.shed_id;
  if p_flock is null and p_shed is null then return jsonb_build_object('choices',choices); end if;
  select f.arrival_date into arrival from public.flock_placements fp join public.flocks f on fp.flock_id=f.id
    where fp.flock_id=p_flock and fp.shed_id=p_shed;
  if not found then raise invalid_parameter_value; end if;
  with collection as (
    select collection_date, sum(total_egg_count) filter(where flock_id=p_flock) as eggs,
      sum(total_egg_count) filter(where flock_id is null) as unassigned
    from public.egg_collections where shed_id=p_shed and collection_date between p_from and p_to group by collection_date
  ), days as (
    select d.day,c.eggs,c.unassigned,l.hens,coalesce(l.revision,0) revision,
      case when l.hens>0 then round(c.eggs*100/l.hens,2)::text end as rate
    from (select p_to-i as day from generate_series(0,p_to-greatest(arrival,p_from)) i) d
    left join collection c on c.collection_date=d.day
    left join farm_private.laying_counts l on l.flock_id=p_flock and l.shed_id=p_shed and l.observed_on=d.day
  )
  select jsonb_build_object('choices',choices,'count',count(*),'missing',count(*) filter(where hens is null),
    'noCollection',count(*) filter(where eggs is null),'zero',count(*) filter(where hens=0),
    'rate',case when count(rate)=count(*) then round(sum(eggs)*100/nullif(sum(hens),0),2)::text end,
    'entries',coalesce((select jsonb_agg(to_jsonb(part) order by day desc) from
      (select day,eggs::text,unassigned::text,hens,revision,rate from days order by day desc limit 50 offset p_offset) part),'[]'))
    into result from days;
  return result;
end;
$$;
create function public.lay_report(p_flock uuid,p_shed uuid,p_from date,p_to date,p_offset integer)
returns jsonb language sql stable security invoker set search_path=''
return farm_private.lay_report(p_flock,p_shed,p_from,p_to,p_offset);

-- Period activity and current balances are independent. Preserve decimal precision to the UI.
create function farm_private.ledger_report(p_kind text,p_from date,p_to date,p_customer uuid,p_offset integer)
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
      select id,id sale_id,sold_on as day,customer_name customer,product||' sale' kind,total_amount amount,due_on,outstanding
      from sales where sold_on between p_from and p_to
      union all
      select p.id,p.sale_id,p.paid_on,s.customer_name,s.product||' payment',p.amount,null,null
      from sales s join public.customer_payments p on p.sale_id=s.id where p.paid_on between p_from and p_to
    )
    select jsonb_build_object('count',count(*),'summary',jsonb_build_array(
      'Egg sales',coalesce(sum(amount) filter(where kind='Egg sale'),0)::text,
      'Feed sales',coalesce(sum(amount) filter(where kind='Feed sale'),0)::text,
      'Payments received',coalesce(sum(amount) filter(where due_on is null),0)::text,
      'Outstanding now',(select coalesce(sum(outstanding),0)::text from sales),
      'Overdue now',(select coalesce(sum(outstanding),0)::text from sales where due_on<today)),
      'entries',coalesce((select jsonb_agg(to_jsonb(part) order by day desc,id) from
        (select id,sale_id,day,customer,kind,amount::text,due_on,outstanding::text from activity order by day desc,id limit 50 offset p_offset) part),'[]'))
      into result from activity;
  end if;
  return result||jsonb_build_object('choices',choices);
end;
$$;
create function public.ledger_report(p_kind text,p_from date,p_to date,p_customer uuid,p_offset integer)
returns jsonb language sql stable security invoker set search_path=''
return farm_private.ledger_report(p_kind,p_from,p_to,p_customer,p_offset);

revoke all on function farm_private.save_laying_count(uuid,uuid,date,integer,integer,text,uuid),
  public.save_laying_count(uuid,uuid,date,integer,integer,text,uuid),
  farm_private.lay_report(uuid,uuid,date,date,integer), public.lay_report(uuid,uuid,date,date,integer),
  farm_private.ledger_report(text,date,date,uuid,integer), public.ledger_report(text,date,date,uuid,integer)
  from public,anon,authenticated,service_role,supabase_auth_admin;
grant execute on function farm_private.save_laying_count(uuid,uuid,date,integer,integer,text,uuid),
  public.save_laying_count(uuid,uuid,date,integer,integer,text,uuid),
  farm_private.lay_report(uuid,uuid,date,date,integer), public.lay_report(uuid,uuid,date,date,integer),
  farm_private.ledger_report(text,date,date,uuid,integer), public.ledger_report(text,date,date,uuid,integer)
  to authenticated;
