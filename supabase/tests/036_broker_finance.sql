begin;
select '1..1';
insert into auth.users(id,email) values
 ('ac000000-0000-4000-8000-000000000001','broker-admin@example.test'),
 ('ac000000-0000-4000-8000-000000000002','broker-worker@example.test');
insert into public.user_roles(user_id,role_id) select 'ac000000-0000-4000-8000-000000000001',id from public.roles where code='admin';
insert into public.roles(code,name) values ('broker_purchase_test','Purchase entry test');
insert into public.role_permissions(role_id,permission_id)
 select r.id,p.id from public.roles r cross join public.permissions p
 where r.code='broker_purchase_test' and p.code='purchases.create';
insert into public.user_roles(user_id,role_id)
 select 'ac000000-0000-4000-8000-000000000002',id from public.roles where code='broker_purchase_test';
set local role authenticated;
do $$
declare
 pay_receipt uuid; b uuid; s uuid; i uuid; receipt uuid; pay uuid; sub uuid:=gen_random_uuid(); d date:=current_date;
 r jsonb; review jsonb; recipe uuid; batch uuid; sale uuid; customer uuid; formula uuid;
begin
 perform set_config('request.jwt.claims','{"sub":"ac000000-0000-4000-8000-000000000001"}',true);
 b:=public.save_broker(null,'Test Broker',gen_random_uuid());
 s:=public.save_ingredient_purchase_setup('supplier','Test supplier',gen_random_uuid());
 i:=public.save_ingredient_purchase_setup('ingredient','Test grain',gen_random_uuid());
 perform public.record_ingredient_purchase(i,s,d,'250','4000',gen_random_uuid(),gen_random_uuid());
 receipt:=public.receive_material(i,s,d,'250',null,'17',b,'quintal','40',sub,gen_random_uuid());
 if public.receive_material(i,s,d,'250',null,'17',b,'quintal','40',sub,gen_random_uuid())<>receipt then raise exception 'duplicate'; end if;
 begin
  perform public.receive_material(i,s,d,'250',null,'17',b,'fixed','100',sub,gen_random_uuid());
  raise exception 'changed retry accepted';
 exception when sqlstate 'P0409' then null; end;
 if not exists(select from public.ingredient_purchase_history where id=receipt and material_cost::numeric=4250 and purchase_cost::numeric=4350 and brokerage::numeric=100) then raise exception 'wrong costs'; end if;
 if not exists(select from public.spending_report_entries where record_id=receipt and amount::numeric=4350 and remarks like '%Test Broker%') then raise exception 'spending breakdown';end if;
 pay:=public.pay_broker(b,d,'70','Part',sub,gen_random_uuid(),null);
 if pay<>public.pay_broker(b,d,'70','Part',sub,gen_random_uuid(),null) then raise exception 'payment retry';end if;
 r:=public.broker_statement(b,d,d,0);
 if (r->>'current')::numeric<>30 or (r->>'count')::int<>2 then raise exception 'wrong ledger %',r;end if;
 begin
  perform public.pay_broker(b,d,'50',null,gen_random_uuid(),gen_random_uuid(),null);
  raise exception 'missing warning';
 exception when sqlstate 'P0409' then null;end;
 perform public.pay_broker(b,d,'50','Advance',gen_random_uuid(),gen_random_uuid(),r->>'current');
 begin
  perform public.pay_broker(b,d,'50',null,gen_random_uuid(),gen_random_uuid(),r->>'current');
  raise exception 'stale confirmation';
 exception when sqlstate 'P0409' then null;end;
 recipe:=public.record_feed_formula_version('Test feed','1',jsonb_build_array(jsonb_build_object('ingredientId',i,'quantityKg','1')),gen_random_uuid(),gen_random_uuid());
 select formula_id into formula from public.feed_formula_versions where id=recipe;
 batch:=public.record_feed_batch(recipe,d,'100',gen_random_uuid(),gen_random_uuid());
 if (select ingredient_cost::numeric from public.feed_batch_history where id=batch)<>1670 then raise exception 'feed costs';end if;
 customer:=public.create_customer('Customer',gen_random_uuid());
 sale:=public.record_feed_sale(customer,formula,d,d,'Cash','10','10',gen_random_uuid(),gen_random_uuid());
 pay_receipt:=public.save_receipt(sale,d,'100',sub,gen_random_uuid(),'Received by UPI');
 if not exists(select from public.customer_payment_history where sale_id=sale and remarks='Received by UPI') or not (public.ledger_report('sales',d,d,customer,0)->'entries' @> '[{"remarks":"Received by UPI"}]') then raise exception 'missing remarks';end if;
 begin
  perform public.record_customer_payment(sale,d,'100',sub,gen_random_uuid());
  raise exception 'different remarks';
 exception when sqlstate 'P0409' then null;end;
 review:=public.review_posting('customer_payments',pay_receipt);
 perform public.change_posting('customer_payments',pay_receipt,review->>'token',(review->'fields')||'{"remarks":"Corrected UPI"}'::jsonb,'Correct reference',gen_random_uuid());
 if not exists(select from public.customer_payment_history where sale_id=sale and remarks='Corrected UPI') then raise exception 'corrected receipt'; end if;
 review:=public.review_posting('ingredient_purchases',receipt);
 perform public.change_posting('ingredient_purchases',receipt,review->>'token',(review->'fields')||'{"brokerage_value":"20"}'::jsonb,'Correct fee',gen_random_uuid());
 review:=public.review_posting('broker_payments',pay);
 perform public.change_posting('broker_payments',pay,review->>'token',(review->'fields')||'{"amount":"40"}'::jsonb,'Correct payment',gen_random_uuid());
 r:=public.broker_statement(b,d,d,0);
 if (r->>'current')::numeric<>-40 then raise exception 'wrong corrected balance %',r;end if;
 perform public.receive_material(i,s,d+1,'250','4250',null,b,'percent','2',gen_random_uuid(),gen_random_uuid());
 r:=public.broker_statement(b,d+1,d+1,0);
 if (r->>'opening')::numeric<>-40 or (r->>'current')::numeric<>45 then raise exception 'advance carry %',r;end if;
 for n in 1..51 loop
   perform public.receive_material(i,s,d+1,'1','1',null,b,'kg','1',gen_random_uuid(),gen_random_uuid());
 end loop;
 r:=public.broker_statement(b,d,d+1,50);
 if (r->>'count')::int<>55 or jsonb_array_length(r->'entries')<>5 or (r->>'current')::numeric<>96 then raise exception 'full balance';end if;
 if (select ingredient_cost::numeric from public.feed_batch_history where id=batch)<>1670 then raise exception 'historical batch cost changed';end if;
 receipt:=public.receive_material(i,s,d,'250','4251',null,b,'fixed','100',gen_random_uuid(),gen_random_uuid());
 review:=public.review_posting('ingredient_purchases',receipt);
 perform public.pay_broker(b,d,'196',null,gen_random_uuid(),gen_random_uuid(),null);
 begin
  perform public.change_posting('ingredient_purchases',receipt,review->>'token',null,'Stale review',gen_random_uuid());
  raise exception 'accepted stale preview';
 exception when sqlstate 'P0409' then null;end;
 review:=public.review_posting('ingredient_purchases',receipt);
 perform public.change_posting('ingredient_purchases',receipt,review->>'token',null,'Remove duplicate',gen_random_uuid());
 r:=public.broker_statement(b,d,d+1,0);
 if (r->>'current')::numeric<>-100 or (r->>'paid')::numeric<>286 then raise exception 'reversal lost payment';end if;
 perform set_config('request.jwt.claims','{"sub":"ac000000-0000-4000-8000-000000000002"}',true);
 if not exists(select from public.brokers where id=b) then raise exception 'buyer missing broker name'; end if;
 begin
  perform public.pay_broker(b,d,'1',null,gen_random_uuid(),gen_random_uuid(),null);
  raise exception 'unauthorized payment';
 exception when insufficient_privilege then null;end;
 begin
  perform public.broker_statement(b,d,d,0);
  raise exception 'unauthorized read';
 exception when insufficient_privilege then null;end;
end;
$$;
select 'ok 1 - pricing, broker payments, advances, corrections, receipt notes, paging and permissions';
rollback;
