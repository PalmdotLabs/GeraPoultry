begin;
select '1..1';

insert into auth.users(id,email) values
  ('d9000000-0000-4000-8000-000000000001','feed-distribution-admin@example.test'),
  ('d9000000-0000-4000-8000-000000000002','feed-distribution-reader@example.test'),
  ('d9000000-0000-4000-8000-000000000003','feed-egg-sales-reader@example.test'),
  ('d9000000-0000-4000-8000-000000000006','feed-distribution-worker@example.test');
insert into public.roles(code,name) values
  ('feed_distribution_test_reader','Feed distribution test reader'),
  ('feed_egg_sales_test_reader','Egg-only sales test reader'),
  ('feed_distribution_test_worker','Feed distribution test worker');
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where (r.code='feed_distribution_test_reader' and p.code='feed.distribution.read')
   or (r.code='feed_egg_sales_test_reader' and p.code='eggs.sales.read')
   or (r.code='feed_distribution_test_worker' and p.code='feed.distribution.create');
insert into public.user_roles(user_id,role_id)
select f.user_id,r.id from (values
  ('d9000000-0000-4000-8000-000000000001'::uuid,'admin'),
  ('d9000000-0000-4000-8000-000000000002'::uuid,'feed_distribution_test_reader'),
  ('d9000000-0000-4000-8000-000000000003'::uuid,'feed_egg_sales_test_reader'),
  ('d9000000-0000-4000-8000-000000000006'::uuid,'feed_distribution_test_worker')
) f(user_id,code) join public.roles r on r.code=f.code;
insert into public.sheds(id,name) values
  ('d9000000-0000-4000-8000-000000000004','Distribution test shed'),
  ('d9000000-0000-4000-8000-000000000005','Distribution other shed');

set local role authenticated;
do $$
declare
  shed uuid := 'd9000000-0000-4000-8000-000000000004';
  other_shed uuid := 'd9000000-0000-4000-8000-000000000005';
  customer uuid;
  ingredient uuid;
  supplier uuid;
  recipe_version_id uuid;
  formula uuid;
  transfer uuid;
  unused_return uuid;
  sale uuid;
  transfer_submission uuid := gen_random_uuid();
  return_submission uuid := gen_random_uuid();
  sale_submission uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claims','{"sub":"d9000000-0000-4000-8000-000000000001"}',true);
  customer := public.create_customer('Feed distribution test customer',gen_random_uuid());
  supplier := public.save_ingredient_purchase_setup('supplier','Feed distribution test supplier',gen_random_uuid());
  ingredient := public.save_ingredient_purchase_setup('ingredient','Feed distribution test ingredient',gen_random_uuid());
  perform public.record_ingredient_purchase(ingredient,supplier,'2026-11-26','100','1000',gen_random_uuid(),gen_random_uuid());
  recipe_version_id := public.record_feed_formula_version('Feed distribution test product','1',
    jsonb_build_array(jsonb_build_object('ingredientId',ingredient,'quantityKg','1')),gen_random_uuid(),gen_random_uuid());
  select formula_id into strict formula from public.feed_formula_versions where id=recipe_version_id;
  perform public.record_feed_batch(recipe_version_id,'2026-11-26','100',gen_random_uuid(),gen_random_uuid());

  transfer := public.record_feed_shed_movement(formula,shed,'2026-11-26','transfer','30',transfer_submission,gen_random_uuid());
  if public.record_feed_shed_movement(formula,shed,'2026-11-26','transfer','30.0',transfer_submission,gen_random_uuid())<>transfer
    or not exists (select 1 from public.finished_feed_stock where id=formula and quantity_kg='70') then
    raise exception 'Transfer did not immediately deduct from the mill or replay safely';
  end if;
  begin
    perform public.record_feed_shed_movement(formula,other_shed,'2026-11-26','return','1',gen_random_uuid(),gen_random_uuid());
    raise exception 'Shed returned feed it did not receive';
  exception when sqlstate 'P0409' then null;
  end;
  begin
    perform public.record_feed_shed_movement(formula,shed,'2026-11-26','return','31',gen_random_uuid(),gen_random_uuid());
    raise exception 'Shed returned more than net transfers';
  exception when sqlstate 'P0409' then null;
  end;
  unused_return := public.record_feed_shed_movement(formula,shed,'2026-11-26','return','5',return_submission,gen_random_uuid());
  if public.record_feed_shed_movement(formula,shed,'2026-11-26','return','5.0',return_submission,gen_random_uuid())<>unused_return
    or not exists (select 1 from public.finished_feed_stock where id=formula and quantity_kg='75')
    or not exists (select 1 from public.feed_shed_summary where formula_id=formula and shed_id=shed
      and transferred_kg='30' and returned_kg='5' and net_transferred_kg='25') then
    raise exception 'Return did not replenish mill stock or reconcile the shed movement';
  end if;

  begin
    perform public.record_feed_sale(customer,formula,'2026-11-26','2026-11-26','Same day','75.01','25',gen_random_uuid(),gen_random_uuid());
    raise exception 'Overdrawn external feed sale accepted';
  exception when sqlstate 'P0409' then null;
  end;
  sale := public.record_feed_sale(customer,formula,'2026-11-26','2026-11-26','Same day','20','25',sale_submission,gen_random_uuid());
  if public.record_feed_sale(customer,formula,'2026-11-26','2026-11-26','Same day','20','25.00',sale_submission,gen_random_uuid())<>sale
    or not exists (select 1 from public.finished_feed_stock where id=formula and quantity_kg='55')
    or not exists (select 1 from public.feed_sale_history where id=sale and quantity_kg='20' and total_amount='500.00')
    or (select count(*) from public.customer_sales where customer_id=customer)<>1 then
    raise exception 'Sale did not reconcile stock and finance';
  end if;
  begin
    perform public.record_feed_sale(customer,formula,'2026-11-26','2026-11-26','Same day','21','25',sale_submission,gen_random_uuid());
    raise exception 'Changed sale replay accepted';
  exception when sqlstate 'P0409' then null;
  end;

  perform public.record_customer_payment(sale,'2026-11-27','150',gen_random_uuid(),gen_random_uuid());
  if not exists (select 1 from public.get_feed_open_sales('2026-11-27') where id=sale and outstanding='350.00' and overdue)
    or not exists (select 1 from public.get_customer_receivable_totals('2026-11-27') where customer_id=customer and outstanding='350.00')
    or (select count(*) from public.audit_events where target_id=unused_return::text and action='feed.shed.moved')<>1
    or (select count(*) from public.audit_events where target_id=sale::text and action='feed.sale.recorded')<>1 then
    raise exception 'Shared partial payment, balance or audit did not reconcile';
  end if;

  perform set_config('request.jwt.claims','{"sub":"d9000000-0000-4000-8000-000000000006"}',true);
  if public.get_feed_return_availability(formula,shed) is distinct from '25'
    or public.get_feed_return_availability(formula,other_shed) is distinct from '0'
    or exists (select 1 from public.feed_shed_history) then
    raise exception 'Movement-only access must see the specific return balance without gaining movement history';
  end if;
  begin
    perform public.get_feed_return_availability(formula,gen_random_uuid());
    raise exception 'A nonexistent shed returned an available weight';
  exception when sqlstate 'P0404' then null;
  end;

  perform set_config('request.jwt.claims','{"sub":"d9000000-0000-4000-8000-000000000002"}',true);
  begin
    perform public.get_feed_return_availability(formula,shed);
    raise exception 'Distribution reader accessed the return entry lookup';
  exception when insufficient_privilege then null;
  end;
  if not exists (select 1 from public.finished_feed_stock where id=formula and quantity_kg='55')
    or not exists (select 1 from public.feed_shed_summary where formula_id=formula and shed_id=shed)
    or exists (select 1 from public.feed_sale_history) or exists (select 1 from public.feed_batch_history) then
    raise exception 'Distribution readers did not get stock or saw private cost or sale details';
  end if;
  begin
    perform public.record_feed_shed_movement(formula,shed,'2026-11-27','transfer','1',gen_random_uuid(),gen_random_uuid());
    raise exception 'Distribution reader posted a movement';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims','{"sub":"d9000000-0000-4000-8000-000000000003"}',true);
  if exists (select 1 from public.customer_sales where id=sale) or exists (select 1 from public.feed_sale_history) then
    raise exception 'Egg-only reader saw a feed sale';
  end if;
end;
$$;
select 'ok 1 - direct transfers, unused returns, mill balances, feed sales, shared payments, retry and permissions';
rollback;
