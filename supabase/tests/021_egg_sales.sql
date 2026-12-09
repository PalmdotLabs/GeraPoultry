begin;
select '1..1';

insert into auth.users(id,email) values
  ('d8000000-0000-4000-8000-000000000001','egg-sale-admin@example.test'),
  ('d8000000-0000-4000-8000-000000000002','egg-sale-tray-clerk@example.test');
insert into public.roles(code,name) values ('egg_sales_test_trays','Egg sales test tray clerk');
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code='egg_sales_test_trays' and p.code in ('trays.read','trays.create');
insert into public.user_roles(user_id,role_id)
select f.user_id,r.id from (values
  ('d8000000-0000-4000-8000-000000000001'::uuid,'admin'),
  ('d8000000-0000-4000-8000-000000000002'::uuid,'egg_sales_test_trays')
) f(user_id,code) join public.roles r on r.code=f.code;
insert into public.egg_grades(id,name) values ('d8000000-0000-4000-8000-000000000003','Sales test grade');
insert into public.sheds(id,name) values ('d8000000-0000-4000-8000-000000000004','Sales test shed');

insert into public.cold_storage_locations(id,name) values ('d8000000-0000-4000-8000-000000000009', 'Cold storage test facility');

set local role authenticated;
do $$
declare
  facility_id uuid := 'd8000000-0000-4000-8000-000000000009';
  grade uuid := 'd8000000-0000-4000-8000-000000000003';
  shed uuid := 'd8000000-0000-4000-8000-000000000004';
  customer uuid;
  supplier uuid;
  sale uuid;
  payment uuid;
  mixed_sale uuid;
  mixed_submission uuid := gen_random_uuid();
  submission uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claims','{"sub":"d8000000-0000-4000-8000-000000000001"}',true);
  customer := public.create_customer('Sales test customer',gen_random_uuid());
  supplier := public.save_ingredient_purchase_setup('supplier','Sales test supplier',gen_random_uuid());
  perform public.record_paper_tray_purchase(supplier,'2026-11-26',12,'24.00',gen_random_uuid(),gen_random_uuid());
  perform public.record_egg_collection('2026-11-25',shed,'AM',grade,20,4,15,gen_random_uuid(),gen_random_uuid(),null);
  perform public.record_egg_purchase(grade,'Sales test supplier','2026-11-26',80,'400.00',gen_random_uuid(),gen_random_uuid());
  perform public.set_egg_stock_inclusion(false,gen_random_uuid());
  perform public.record_egg_storage_movement(grade,'2026-11-26','store',90,false,gen_random_uuid(),gen_random_uuid(),facility_id);
  perform public.set_egg_stock_inclusion(true,gen_random_uuid());

  if not exists (select 1 from public.get_egg_stock() where grade_id=grade and stock_count='115')
    or not exists (select 1 from public.get_egg_saleable_stock() where grade_id=grade and available_eggs='10') then
    raise exception 'Cold or dirty eggs were incorrectly available for sale';
  end if;
  begin
    perform public.record_egg_sale(customer,grade,'2026-11-26','2026-11-26','Same day',11,'6.125','plastic',4,gen_random_uuid(),gen_random_uuid());
    raise exception 'An oversale used cold or dirty eggs';
  exception when sqlstate 'P0409' then null;
  end;

  perform public.record_egg_storage_movement(grade,'2026-11-26','recover',20,false,gen_random_uuid(),gen_random_uuid(),facility_id);
  sale := public.record_egg_sale(customer,grade,'2026-11-26','2026-11-26','Same day',30,'6.125','plastic',4,submission,gen_random_uuid());
  if public.record_egg_sale(customer,grade,'2026-11-26','2026-11-26','Same day',30,'6.1250','plastic',4,submission,gen_random_uuid()) <> sale
    or not exists (select 1 from public.egg_sale_history where id=sale and total_amount='183.75' and tray_count=4)
    or not exists (select 1 from public.get_egg_storage_stock() where grade_id=grade and location='available'
      and stock_count='15' and farm_good_count='0' and purchased_count='0')
    or not exists (select 1 from public.get_egg_storage_stock() where grade_id=grade and location='cold' and stock_count='70') then
    raise exception 'Sale did not reconcile money, available stock, cold stock or replay';
  end if;
  begin
    perform public.record_egg_sale(customer,grade,'2026-11-26','2026-11-26','Same day',30,'6','plastic',4,submission,gen_random_uuid());
    raise exception 'Changed sale replay accepted';
  exception when sqlstate 'P0409' then null;
  end;

  payment := public.record_customer_payment(sale,'2026-11-26','50',submission,gen_random_uuid());
  if public.record_customer_payment(sale,'2026-11-26','50.00',submission,gen_random_uuid()) <> payment then
    raise exception 'Payment replay duplicated an entry';
  end if;
  perform public.record_customer_payment(sale,'2026-11-27','25.75',gen_random_uuid(),gen_random_uuid());
  begin
    perform public.record_customer_payment(sale,'2026-11-27','108.01',gen_random_uuid(),gen_random_uuid());
    raise exception 'Payment exceeded the outstanding balance';
  exception when sqlstate 'P0409' then null;
  end;
  if not exists (select 1 from public.get_customer_open_sales('2026-11-27') where id=sale and outstanding='108.00' and overdue)
    or not exists (select 1 from public.get_customer_receivable_totals('2026-11-26') where customer_id=customer
      and outstanding='108.00' and overdue_amount='0.00')
    or (select count(*) from public.customer_payment_history where sale_id=sale) <> 2 then
    raise exception 'Partial payments, customer total or overdue dates do not reconcile';
  end if;

  perform public.record_plastic_tray_activity(customer,'2026-11-27','good',1,gen_random_uuid(),gen_random_uuid());
  perform public.record_plastic_tray_activity(customer,'2026-11-27','damaged',1,gen_random_uuid(),gen_random_uuid());
  perform public.record_plastic_tray_activity(customer,'2026-11-27','adjustment',1,gen_random_uuid(),gen_random_uuid());
  begin
    perform public.record_plastic_tray_activity(customer,'2026-11-27','good',2,gen_random_uuid(),gen_random_uuid());
    raise exception 'Tray returns exceeded outstanding trays';
  exception when sqlstate 'P0409' then null;
  end;
  if not exists (select 1 from public.get_plastic_tray_balances() where customer_id=customer and issued='4'
      and good='1' and damaged='1' and adjustments='1' and outstanding='1') then
    raise exception 'Plastic tray balance is incorrect';
  end if;
  perform public.record_egg_storage_movement(grade,'2026-11-27','recover',10,false,gen_random_uuid(),gen_random_uuid(),facility_id);
  perform public.record_egg_sale(customer,grade,'2026-11-27','2026-11-28','Next day',10,'5','paper',2,gen_random_uuid(),gen_random_uuid());
  if not exists (select 1 from public.get_paper_tray_dispatches() where customer_name='Sales test customer' and quantity=2)
    or not exists (select 1 from public.paper_tray_purchase_history where supplier_name='Sales test supplier' and quantity=12)
    or not exists (select 1 from public.get_plastic_tray_balances() where customer_id=customer and outstanding='1')
    or (select count(*) from public.audit_events where target_id=sale::text and action='egg.sale.recorded') <> 1 then
    raise exception 'Paper tray dispatch affected plastic balances or sale audit history';
  end if;

  perform public.record_egg_storage_movement(grade,'2026-11-27','recover',10,false,gen_random_uuid(),gen_random_uuid(),facility_id);
  begin
    perform public.record_egg_sale_with_trays(customer,grade,'2026-11-28','2026-11-28','Same day',10,'5',2,-1,mixed_submission,gen_random_uuid());
    raise exception 'Negative paper tray count accepted';
  exception when invalid_parameter_value then null;
  end;
  mixed_sale := public.record_egg_sale_with_trays(customer,grade,'2026-11-28','2026-11-28','Same day',10,'5',2,3,mixed_submission,gen_random_uuid());
  if public.record_egg_sale_with_trays(customer,grade,'2026-11-28','2026-11-28','Same day',10,'5.0',2,3,mixed_submission,gen_random_uuid()) <> mixed_sale
    or not exists (select 1 from public.egg_sale_history where id=mixed_sale
      and plastic_tray_count=2 and paper_tray_count=3 and total_amount='50.00')
    or not exists (select 1 from public.get_plastic_tray_balances() where customer_id=customer and outstanding='3')
    or not exists (select 1 from public.get_paper_tray_dispatches() where sale_id=mixed_sale and quantity=3)
    or (select count(*) from public.audit_events where target_id=mixed_sale::text and action='egg.sale.recorded') <> 1
    or not exists (select 1 from public.audit_events where target_id=mixed_sale::text and action='egg.sale.recorded'
      and metadata @> '{"plasticTrayCount":2,"paperTrayCount":3}') then
    raise exception 'Mixed tray counts, balance, dispatch or retry did not reconcile';
  end if;
  begin
    perform public.record_egg_sale_with_trays(customer,grade,'2026-11-28','2026-11-28','Same day',10,'5',2,4,mixed_submission,gen_random_uuid());
    raise exception 'Changed tray counts accepted on replay';
  exception when sqlstate 'P0409' then null;
  end;

  perform set_config('request.jwt.claims','{"sub":"d8000000-0000-4000-8000-000000000002"}',true);
  if exists (select 1 from public.egg_sale_history) or exists (select 1 from public.customer_payment_history) then
    raise exception 'Tray permissions exposed monetary records';
  end if;
  begin
    perform public.record_plastic_tray_activity(customer,'2026-11-27','adjustment',1,gen_random_uuid(),gen_random_uuid());
    raise exception 'Tray clerk posted administrator adjustment';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
do $$
begin
  if not exists (select 1 from farm_private.egg_sale_allocations a
    join public.egg_sales e on e.sale_id=a.sale_id where e.grade_id='d8000000-0000-4000-8000-000000000003'
      and e.egg_count=30 and a.collection_id is not null and a.egg_count=20)
    or not exists (select 1 from farm_private.egg_sale_allocations a
      join public.egg_sales e on e.sale_id=a.sale_id where e.grade_id='d8000000-0000-4000-8000-000000000003'
        and e.egg_count=30 and a.purchase_id is not null and a.egg_count=10) then
    raise exception 'Sale no longer traces to the original farm and purchase receipts';
  end if;
end;
$$;
select 'ok 1 - sellable stock and FIFO sources, payments, overdue totals, tray activity, retry and permissions';
rollback;
