begin;
select '1..1';

insert into auth.users (id, email) values
  ('d4000000-0000-4000-8000-000000000001', 'expense-admin@example.test'),
  ('d4000000-0000-4000-8000-000000000002', 'expense-recorder@example.test');
insert into public.roles (code, name) values ('expense_test_recorder', 'Test expense recorder');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'expense_test_recorder' and p.code = 'expenses.create';
insert into public.user_roles (user_id, role_id)
select f.user_id, r.id from (values
  ('d4000000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('d4000000-0000-4000-8000-000000000002'::uuid, 'expense_test_recorder')
) f(user_id, code) join public.roles r on r.code = f.code;

set local role authenticated;
do $$
declare
  category uuid;
  expense uuid;
  submission uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claims','{"sub":"d4000000-0000-4000-8000-000000000001"}',true);
  category := public.create_expense_category('Expense test repairs',gen_random_uuid());
  perform set_config('request.jwt.claims','{"sub":"d4000000-0000-4000-8000-000000000002"}',true);
  if not exists (select 1 from public.expense_categories where id = category) then
    raise exception 'Recorder cannot read expense categories';
  end if;
  begin
    perform public.create_expense_category('Unauthorized category',gen_random_uuid());
    raise exception 'Recorder modified expense categories';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.record_expense(category,'0','2026-11-27','Cash',submission,gen_random_uuid());
    raise exception 'Expense accepted zero amount';
  exception when invalid_parameter_value then null;
  end;
  expense := public.record_expense(category,'0.10','2026-11-27','Cash',submission,gen_random_uuid(),'Repairs');
  perform public.record_expense(category,'0.20','2026-11-27','UPI',gen_random_uuid(),gen_random_uuid());
  perform public.record_expense(category,'5.00','2026-11-26','UPI',gen_random_uuid(),gen_random_uuid());
  if public.record_expense(category,'0.100','2026-11-27','Cash',submission,gen_random_uuid(),'Repairs') <> expense then
    raise exception 'Expense replay did not return the original record';
  end if;
  if exists (select 1 from public.get_daily_expense_totals('2026-11-27')) or exists (select 1 from public.expense_history) then
    raise exception 'Create-only expense access disclosed financial records';
  end if;

  perform set_config('request.jwt.claims','{"sub":"d4000000-0000-4000-8000-000000000001"}',true);
  if not exists (select 1 from public.get_daily_expense_totals('2026-11-27') where category_id = category and total_amount = '0.30')
    or not exists (select 1 from public.expense_history where id = expense and payment_method = 'Cash' and remarks = 'Repairs')
    or exists (select 1 from public.get_daily_expense_totals('2026-01-01') where category_id = category)
    or (select count(*) from public.audit_events where target_id = expense::text and action = 'expense.recorded') <> 1 then
    raise exception 'Expense history, exact totals, date filter or audit did not reconcile';
  end if;
end;
$$;

select 'ok 1 - expenses, exact date and category totals, replay, permissions and audit';
rollback;
