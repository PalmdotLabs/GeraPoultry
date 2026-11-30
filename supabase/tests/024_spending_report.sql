begin;
select '1..1';

insert into auth.users(id,email) values
 ('db000000-0000-4000-8000-000000000001','spend-admin@example.test'),
 ('db000000-0000-4000-8000-000000000002','spend-purchases@example.test'),
 ('db000000-0000-4000-8000-000000000003','spend-expenses@example.test'),
 ('db000000-0000-4000-8000-000000000004','spend-writer@example.test');
insert into public.roles(code,name) values
 ('spend_test_purchase_reader','Purchase reporter'),
 ('spend_test_expense_reader','Expense reporter'),
 ('spend_test_writer','Purchase and expense recorder');
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where (r.code='spend_test_purchase_reader' and p.code='purchases.read')
   or (r.code='spend_test_expense_reader' and p.code='expenses.read')
   or (r.code='spend_test_writer' and p.code in ('purchases.create','expenses.create'));
insert into public.user_roles(user_id,role_id)
select f.user_id,r.id from (values
 ('db000000-0000-4000-8000-000000000001'::uuid,'admin'),
 ('db000000-0000-4000-8000-000000000002'::uuid,'spend_test_purchase_reader'),
 ('db000000-0000-4000-8000-000000000003'::uuid,'spend_test_expense_reader'),
 ('db000000-0000-4000-8000-000000000004'::uuid,'spend_test_writer')
) f(user_id,code) join public.roles r on r.code=f.code;
insert into public.breeds(id,name) values ('db000000-0000-4000-8000-000000000005','Spending QA breed');
insert into public.sheds(id,name) values ('db000000-0000-4000-8000-000000000006','Spending QA shed');
insert into public.egg_grades(id,name) values ('db000000-0000-4000-8000-000000000007','Spending QA grade');

set local role authenticated;
do $$
declare
  supplier uuid;
  ingredient uuid;
  medicine uuid;
  vaccine uuid;
  expense_category uuid;
  egg_purchase uuid;
  report record;
  report_page_two record;
begin
  perform set_config('request.jwt.claims','{"sub":"db000000-0000-4000-8000-000000000001"}',true);
  supplier := public.save_ingredient_purchase_setup('supplier','Spending QA supplier',gen_random_uuid());
  ingredient := public.save_ingredient_purchase_setup('ingredient','Spending QA ingredient',gen_random_uuid());
  medicine := public.create_medicine('Spending QA medicine',gen_random_uuid());
  vaccine := public.create_vaccine('Spending QA vaccine',gen_random_uuid());
  expense_category := public.create_expense_category('Spending QA repairs',gen_random_uuid());
  perform public.record_ingredient_purchase(ingredient,supplier,'2040-01-02','5','12.50',gen_random_uuid(),gen_random_uuid());
  perform public.record_medicine_purchase(medicine,'medicine',supplier,'2040-01-02','4.25',gen_random_uuid(),gen_random_uuid(),'1');
  perform public.record_medicine_purchase(vaccine,'vaccine',supplier,'2040-01-02','5.75',gen_random_uuid(),gen_random_uuid());
  perform public.register_flock_with_purchase('SPEND-QA','db000000-0000-4000-8000-000000000005','2040-01-03',0,'days',20,
    '[{"shedId":"db000000-0000-4000-8000-000000000006","birdCount":20}]',supplier,'2040-01-02','20.00',gen_random_uuid(),gen_random_uuid());
  egg_purchase := public.record_egg_purchase('db000000-0000-4000-8000-000000000007','Spending QA supplier','2040-01-02',3,'6.60',gen_random_uuid(),gen_random_uuid());
  perform public.record_paper_tray_purchase(supplier,'2040-01-02',3,'3.90',gen_random_uuid(),gen_random_uuid());
  perform public.record_expense(expense_category,'0.10','2040-01-02','Cash',gen_random_uuid(),gen_random_uuid(),'First expense');
  perform public.record_expense(expense_category,'0.20','2040-01-02','UPI',gen_random_uuid(),gen_random_uuid(),'Second expense');

  select * into strict report from public.get_spending_report('2040-01-02','2040-01-02','',0);
  if report.total_amount<>'53.30' or report.entry_count<>'8' or jsonb_array_length(report.categories)<>7
    or not (report.entries @> jsonb_build_array(jsonb_build_object('record_id',egg_purchase,'description','Spending QA grade','amount','6.60')))
    or not (report.entries @> '[{"description":"SPEND-QA","quantity":"20 birds","amount":"20.00"}]'::jsonb) then
    raise exception 'Seven categories, exact totals and original records did not reconcile';
  end if;
  select * into strict report from public.get_spending_report('2040-01-02','2040-01-02','expense:' || expense_category,0);
  if report.total_amount<>'0.30' or report.entry_count<>'2'
    or not (report.entries @> '[{"payment_method":"UPI","remarks":"Second expense"}]'::jsonb) then
    raise exception 'Expense category filter or detail mismatch';
  end if;

  for i in 1..51 loop
    perform public.record_expense(expense_category,'1.20','2040-01-03','Cash',gen_random_uuid(),gen_random_uuid());
  end loop;
  select * into strict report from public.get_spending_report('2040-01-03','2040-01-03','',0);
  select * into strict report_page_two from public.get_spending_report('2040-01-03','2040-01-03','',50);
  if report.total_amount<>'61.20' or report.entry_count<>'51' or jsonb_array_length(report.entries)<>50
    or report_page_two.total_amount<>report.total_amount or jsonb_array_length(report_page_two.entries)<>1
    or report.entries @> report_page_two.entries then
    raise exception 'Page totals or stable pagination are incorrect';
  end if;
  select * into strict report from public.get_spending_report('2040-01-01','2040-01-01','',0);
  if report.entry_count<>'0' or report.total_amount<>'0' or report.entries<>'[]'::jsonb then
    raise exception 'Date boundaries or empty result are incorrect';
  end if;

  perform set_config('request.jwt.claims','{"sub":"db000000-0000-4000-8000-000000000002"}',true);
  select * into strict report from public.get_spending_report('2040-01-02','2040-01-02','',0);
  if report.total_amount<>'53.00' or report.entry_count<>'6'
    or not (report.entries @> '[{"description":"SPEND-QA"}]'::jsonb)
    or exists (select 1 from public.flocks where batch_code='SPEND-QA')
    or exists (select 1 from public.spending_report_entries where record_type='expense') then
    raise exception 'Purchase reader did not get purchase details or gained expense/flock access';
  end if;
  perform set_config('request.jwt.claims','{"sub":"db000000-0000-4000-8000-000000000003"}',true);
  select * into strict report from public.get_spending_report('2040-01-02','2040-01-02','',0);
  if report.total_amount<>'0.30' or report.entry_count<>'2'
    or exists (select 1 from public.spending_report_entries where record_id=egg_purchase) then
    raise exception 'Expense reader gained purchase access';
  end if;
  perform set_config('request.jwt.claims','{"sub":"db000000-0000-4000-8000-000000000004"}',true);
  select * into strict report from public.get_spending_report('2040-01-02','2040-01-03','',0);
  if report.entry_count<>'0' or exists (select 1 from public.spending_report_entries) then
    raise exception 'Create-only permissions exposed spending';
  end if;
end;
$$;
select 'ok 1 - spending categories, exact totals, dates, stable paging, source details and permissions';
rollback;
