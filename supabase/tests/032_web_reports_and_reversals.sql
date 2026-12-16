begin;
select '1..1';
insert into auth.users(id,email) values
  ('ab000000-0000-4000-8000-000000000001','admin@example.test'),
  ('ab000000-0000-4000-8000-000000000002','worker@example.test');
insert into public.user_roles(user_id,role_id) select 'ab000000-0000-4000-8000-000000000001',id from public.roles where code='admin';
insert into public.breeds(id,name) values ('ab000000-0000-4000-8000-000000000003','Layer');
insert into public.sheds(id,name) values ('ab000000-0000-4000-8000-000000000004','North'),('ab000000-0000-4000-8000-000000000005','South');
insert into public.egg_grades(id,name) values ('ab000000-0000-4000-8000-000000000006','Grade A');
insert into public.cold_storage_locations(id,name) values ('ab000000-0000-4000-8000-000000000007','Depot');
set local role authenticated;
do $$
declare
  shed uuid:='ab000000-0000-4000-8000-000000000004';
  south uuid:='ab000000-0000-4000-8000-000000000005';
  grade uuid:='ab000000-0000-4000-8000-000000000006';
  depot uuid:='ab000000-0000-4000-8000-000000000007';
  d date:=(now() at time zone 'Asia/Kolkata')::date-1;
  customer uuid; supplier uuid; ingredient uuid; recipe uuid; formula uuid; batch uuid; vaccine uuid;
  flock uuid; collection uuid; sale uuid; pay uuid; tray uuid; expense uuid; replacement uuid; feed_sale uuid;
  original uuid:=gen_random_uuid(); request uuid:=gen_random_uuid(); report jsonb; review jsonb; item jsonb;
begin
  perform set_config('request.jwt.claims','{"sub":"ab000000-0000-4000-8000-000000000001"}',true);
  customer:=public.create_customer('Market',gen_random_uuid());
  supplier:=public.save_ingredient_purchase_setup('supplier','Farm supply',gen_random_uuid());
  ingredient:=public.save_ingredient_purchase_setup('ingredient','Maize',gen_random_uuid());
  perform public.record_ingredient_purchase(ingredient,supplier,d,'100','1000',gen_random_uuid(),gen_random_uuid());
  recipe:=public.record_feed_formula_version('Layer feed','1',jsonb_build_array(jsonb_build_object('ingredientId',ingredient,'quantityKg','1')),gen_random_uuid(),gen_random_uuid());
  select formula_id into formula from public.feed_formula_versions where id=recipe;
  batch:=public.record_feed_batch(recipe,d,'80',gen_random_uuid(),gen_random_uuid());
  perform public.record_feed_shed_movement(formula,shed,d,'transfer','10',gen_random_uuid(),gen_random_uuid());
  perform public.record_feed_shed_movement(formula,shed,d,'return','2',gen_random_uuid(),gen_random_uuid());
  feed_sale:=public.record_feed_sale(customer,formula,d,d,'Cash','20','12',gen_random_uuid(),gen_random_uuid());
  perform public.record_customer_payment(feed_sale,d,'40',gen_random_uuid(),gen_random_uuid());
  vaccine:=public.create_vaccine('Test vaccine',gen_random_uuid());
  perform public.record_medicine_purchase(vaccine,'vaccine',supplier,d,'40',gen_random_uuid(),gen_random_uuid(),'2');
  flock:=public.register_flock('Layers','ab000000-0000-4000-8000-000000000003',d,24,'weeks',100,
    jsonb_build_array(jsonb_build_object('shedId',shed,'birdCount',100)),gen_random_uuid(),gen_random_uuid(),'Layers');
  perform public.record_chick_purchase(flock,supplier,d,'800',gen_random_uuid(),gen_random_uuid());
  perform public.record_vaccination(vaccine,d,gen_random_uuid(),gen_random_uuid(),flock,shed);
  perform public.record_flock_movement(flock,shed,south,d+1,10,gen_random_uuid(),gen_random_uuid());
  perform public.record_flock_mortality(flock,shed,d+1,2,'Loss',gen_random_uuid(),gen_random_uuid());
  collection:=public.record_egg_collection(d,shed,'AM',grade,80,1,1,original,gen_random_uuid(),flock);
  perform public.record_egg_collection(d+1,shed,'AM',grade,18,0,0,gen_random_uuid(),gen_random_uuid(),flock);
  perform public.record_egg_collection(d,shed,'Late',grade,5,0,0,gen_random_uuid(),gen_random_uuid());
  perform public.record_egg_purchase(grade,'Farm supply',d+1,25,'100',gen_random_uuid(),gen_random_uuid());
  perform public.record_egg_storage_movement(grade,d,'store',20,false,gen_random_uuid(),gen_random_uuid(),depot);
  perform public.record_egg_storage_movement(grade,d+1,'recover',5,false,gen_random_uuid(),gen_random_uuid(),depot);
  perform public.record_paper_tray_purchase(supplier,d,12,'24',gen_random_uuid(),gen_random_uuid());
  sale:=public.record_egg_sale_with_trays(customer,grade,d,d,'Cash',50,'5.25',2,1,gen_random_uuid(),gen_random_uuid());
  pay:=public.record_customer_payment(sale,d+1,'20.02',gen_random_uuid(),gen_random_uuid());
  tray:=public.record_plastic_tray_activity(customer,d+1,'damaged',1,gen_random_uuid(),gen_random_uuid());
  expense:=public.record_expense(public.create_expense_category('Repair',gen_random_uuid()),'50',d,'Cash',gen_random_uuid(),gen_random_uuid());
  perform public.save_laying_count(flock,shed,d,100,0,'',gen_random_uuid());
  -- End of disposable example records.
  report:=public.lay_report(flock,shed,d,d+1,0);
  if report->>'rate' is not null or report->>'missing'<>'1' or report#>>'{entries,1,unassigned}'<>'5' then raise exception 'Missing count %',report; end if;
  perform public.save_laying_count(flock,shed,d+1,0,0,'',gen_random_uuid());
  if public.lay_report(flock,shed,d,d+1,0)->>'rate' is not null then raise exception 'Zero should not give a rate'; end if;
  perform public.save_laying_count(flock,shed,d+1,50,1,'Checked',gen_random_uuid());
  if public.lay_report(flock,shed,d,d+1,50)->>'rate' is distinct from '66.67' then raise exception 'Weighted rate'; end if;
  begin
    perform public.save_laying_count(flock,shed,d+1,90,1,'Stale',gen_random_uuid());
    raise exception 'Stale count accepted';
  exception when sqlstate 'P0409' then null; end;
  report:=public.ledger_report('sales',d+1,d+1,customer,0);
  if report#>>'{summary,5}' is distinct from '20.02' or report->>'count'<>'1' then raise exception 'Payment date %',report; end if;
  report:=public.ledger_report('trays',d,d+1,null,50);
  if report#>>'{summary,11}' is distinct from '1' or report#>>'{summary,5}'<>'1' then raise exception 'Trays %',report; end if;
  if (select count(distinct x->>'kind') from jsonb_array_elements(public.list_postings(d,d+1,'',false,0)->'entries') x)<>18 then
    raise exception 'Missing fixture or ledger in the correction register';
  end if;
  -- Roll each replacement back independently so every writer sees the same clean fixture.
  for item in select * from jsonb_array_elements(public.list_postings(d,d+1,'',false,0)->'entries') loop
    review:=public.review_posting(item->>'kind',(item->>'id')::uuid);
    begin
      replacement:=public.change_posting(item->>'kind',(item->>'id')::uuid,review->>'token',
        (review->'fields')||case item->>'kind'
          when 'feed_batches' then '{"produced_kg":"81"}'::jsonb
          when 'ingredient_purchases' then '{"quantity_kg":"110"}'
          when 'customer_sales' then '{"payment_terms":"Revised"}'
          when 'customer_payments' then '{"amount":"19.5"}'
          when 'flocks' then '{"batch_code":"Replacement"}'
          when 'flock_stages' then '{"stage":"Late layers"}'
          when 'flock_movements' then '{"bird_count":"8"}'
          when 'flock_mortality' then '{"bird_count":"1"}'
          when 'feed_shed_movements' then '{"quantity_kg":"4"}'
          when 'plastic_tray_activity' then '{"kind":"good"}'
          when 'vaccinations' then '{"remarks":"Updated"}'
          when 'egg_storage_movements' then jsonb_build_object('moved_on',(d+2)::text)
          when 'egg_collections' then '{"shift":"Revised"}'
          when 'expenses' then '{"payment_method":"Cheque"}'
          else '{"purchase_cost":"125"}' end,'Check replacement',gen_random_uuid());
      if replacement is null or not exists(select from jsonb_array_elements(public.list_postings(d,d+2,'',false,0)->'entries') x
        where x->>'id'=replacement::text) then raise exception 'Missing replacement for %',item; end if;
      raise sqlstate 'P0999';
    exception when sqlstate 'P0999' then null; end;
  end loop;
  review:=public.review_posting('customer_sales',sale);
  perform public.record_customer_payment(sale,d+1,'1',gen_random_uuid(),gen_random_uuid());
  begin
    perform public.change_posting('customer_sales',sale,review->>'token',null,'Old preview',gen_random_uuid());
    raise exception 'Stale preview accepted';
  exception when sqlstate 'P0409' then null; end;
  if not exists(select from jsonb_array_elements(review->'entries') x where x->>'id'=tray::text) then
    raise exception 'Review omitted linked tray return';
  end if;
  begin
    perform public.change_posting('feed_batches',batch,public.review_posting('feed_batches',batch)->>'token',null,'Overdraw',gen_random_uuid());
    raise exception 'Mill overdraft accepted';
  exception when sqlstate 'P0409' then null; end;
  review:=public.review_posting('expenses',expense);
  begin
    perform public.change_posting('expenses',expense,review->>'token',(review->'fields')||'{"created_by":"denied"}','Invalid',gen_random_uuid());
    raise exception 'Protected field accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.change_posting('expenses',expense,review->>'token',(review->'fields')||'{"amount":"0"}','Invalid',gen_random_uuid());
    raise exception 'Invalid expense accepted';
  exception when invalid_parameter_value then null; end;
  if not exists(select from public.expenses where id=expense and amount=50) then raise exception 'Failed correction changed original'; end if;
  replacement:=public.change_posting('expenses',expense,review->>'token',(review->'fields')||'{"amount":"55.40"}','Correct bill',request);
  if public.change_posting('expenses',expense,review->>'token',(review->'fields')||'{"amount":"55.40"}','Correct bill',request)<>replacement
    or not exists(select from public.expenses where id=replacement and amount=55.4) then raise exception 'Correction replay'; end if;

  review:=public.review_posting('egg_collections',collection);
  perform public.change_posting('egg_collections',collection,review->>'token',null,'Wrong receipt',gen_random_uuid());
  if exists(select from public.plastic_tray_activity where id=tray) or exists(select from public.customer_payments where sale_id=sale) or exists(select from public.customer_sales where id=sale)
    or not exists(select from public.customer_sales where id=feed_sale) then raise exception 'Cascade mismatch'; end if;
  begin
    perform public.record_egg_collection(d,shed,'AM',grade,80,1,1,original,gen_random_uuid(),flock);
    raise exception 'Replayed reversed posting';
  exception when sqlstate 'P0409' then null; end;
  if (select count(*) from public.audit_events where action='posting.reversed' and request_id=request)<>1 then
    raise exception 'Audit record missing or duplicated';
  end if;
  perform public.change_posting('flocks',flock,public.review_posting('flocks',flock)->>'token',null,'Wrong flock',gen_random_uuid());
  if exists(select from public.flocks where id=flock) then raise exception 'Flock remains'; end if;
  perform set_config('request.jwt.claims','{"sub":"ab000000-0000-4000-8000-000000000002"}',true);
  begin perform public.review_posting('customer_sales',feed_sale); raise exception 'Exposed preview'; exception when insufficient_privilege then null; end;
  begin perform public.change_posting('customer_sales',feed_sale,'x',null,'Invalid',request); raise exception 'Unauthorized reversal'; exception when insufficient_privilege then null; end;
  begin perform public.ledger_report('trays',d,d+1,null,0); raise exception 'Exposed trays'; exception when insufficient_privilege then null; end;
end;
$$;
select 'ok 1 - reports, explicit counts, audited replacements and reviewed reversals';
rollback;
