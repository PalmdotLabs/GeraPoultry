begin;
select '1..1';
insert into auth.users(id,email) values('ab000000-0000-4000-8000-000000000001','dispatch@example.test');
insert into public.user_roles(user_id,role_id) select 'ab000000-0000-4000-8000-000000000001',id from public.roles where code='admin';
insert into public.egg_grades(id,name) values ('ab000000-0000-4000-8000-000000000006','Dispatch Grade');
set local role authenticated;
do $$
declare
  grade uuid:='ab000000-0000-4000-8000-000000000006';
  d date:=(now() at time zone 'Asia/Kolkata')::date;
  customer uuid; sale uuid; sub uuid:=gen_random_uuid(); review jsonb;
  rates jsonb:='{"plastic":"6","paper":"5.25","loose":"7"}';
begin
  perform set_config('request.jwt.claims','{"sub":"ab000000-0000-4000-8000-000000000001"}',true);
  customer:=public.create_customer('Tray test',gen_random_uuid());
  perform public.record_egg_purchase(grade,'Test source',d,400,'1200',gen_random_uuid(),gen_random_uuid());
  begin
    perform public.record_egg_dispatch(customer,grade,d,d,'Cash',301,rates,10,2,sub,gen_random_uuid());
    raise exception 'Extra trays accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.record_egg_dispatch(customer,grade,d,d,'Cash',301,rates-'loose',6,4,sub,gen_random_uuid());
    raise exception 'Missing loose price accepted';
  exception when invalid_parameter_value then null; end;
  sale:=public.record_egg_dispatch(customer,grade,d,d,'Cash',301,rates,6,4,sub,gen_random_uuid());
  if public.record_egg_dispatch(customer,grade,d,d,'Cash',301,rates,6,4,sub,gen_random_uuid())<>sale
    or not exists(select from public.egg_sale_history where id=sale and total_amount::numeric=1717 and dispatch_rates=rates and unit_price is null)
    or not exists(select from public.get_egg_saleable_stock() where grade_id=grade and available_eggs::integer=99)
    then raise exception 'Incorrect sale or stock'; end if;
  begin
    perform public.record_egg_dispatch(customer,grade,d,d,'Cash',301,rates||'{"loose":"9"}',6,4,sub,gen_random_uuid());
    raise exception 'Conflicting resend allowed';
  exception when sqlstate 'P0409' then null; end;
  review:=public.review_posting('customer_sales',sale);
  sale:=public.change_posting('customer_sales',sale,review->>'token',(review->'fields')||'{"loose_price":"8"}','Correct loose egg rate',gen_random_uuid());
  if not exists(select from public.egg_sale_history where id=sale and total_amount::numeric=1718 and dispatch_rates->>'loose'='8')
    then raise exception 'Incorrect replacement'; end if;
end;
$$;
select 'ok 1 - mixed dispatch balances quantities, rates, stock, replay and corrections';
rollback;
