begin;
select '1..1';

insert into auth.users (id, email) values
  ('d5000000-0000-4000-8000-000000000001', 'expense-correction-admin@example.test'),
  ('d5000000-0000-4000-8000-000000000002', 'expense-correction-employee@example.test'),
  ('d5000000-0000-4000-8000-000000000003', 'expense-correction-creator@example.test');
insert into public.roles (code, name) values
  ('expense_correction_employee', 'Expense correction test employee'),
  ('expense_correction_creator', 'Expense correction test creator');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where (r.code = 'expense_correction_employee'
    and p.code in ('admin.access', 'expenses.read', 'expenses.create'))
  or (r.code = 'expense_correction_creator' and p.code = 'expenses.create');
insert into public.user_roles (user_id, role_id)
select u.id, r.id from (values
  ('d5000000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('d5000000-0000-4000-8000-000000000002'::uuid, 'expense_correction_employee'),
  ('d5000000-0000-4000-8000-000000000003'::uuid, 'expense_correction_creator')
) u(id, code) join public.roles r on r.code = u.code;

set local role authenticated;
do $$
declare
  category uuid;
  expense uuid;
  original_submission uuid := gen_random_uuid();
  correction_submission uuid := gen_random_uuid();
  report record;
begin
  perform set_config('request.jwt.claims', '{"sub":"d5000000-0000-4000-8000-000000000001"}', true);
  category := public.create_expense_category('Expense correction test repairs', gen_random_uuid());

  perform set_config('request.jwt.claims', '{"sub":"d5000000-0000-4000-8000-000000000002"}', true);
  expense := public.record_expense(category, '0.10', '2026-12-10', 'Cash', original_submission, gen_random_uuid(), 'Repairs');
  perform public.record_expense(category, '0.20', '2026-12-10', 'UPI', gen_random_uuid(), gen_random_uuid());
  begin
    perform public.correct_expense_amount(expense, 0, '0.40', 'Employee correction', gen_random_uuid(), gen_random_uuid());
    raise exception 'Employee corrected an expense';
  exception when insufficient_privilege then null;
  end;
  begin
    perform farm_private.correct_expense_amount(expense, 0, '0.40', 'Employee correction', gen_random_uuid(), gen_random_uuid());
    raise exception 'Employee bypassed the public correction wrapper';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.expenses set corrected_amount = 0.40 where id = expense;
    raise exception 'Employee received a direct expense write grant';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', '{"sub":"d5000000-0000-4000-8000-000000000001"}', true);
  begin
    perform public.correct_expense_amount(gen_random_uuid(), 0, '0.40', 'Missing entry', gen_random_uuid(), gen_random_uuid());
    raise exception 'Correction accepted a missing expense';
  exception when sqlstate 'P0404' then null;
  end;
  begin
    perform public.correct_expense_amount(expense, 0, '0.100', 'Same amount', gen_random_uuid(), gen_random_uuid());
    raise exception 'Correction accepted the current amount';
  exception when invalid_parameter_value then null;
  end;
  if (select correction_version from public.expenses where id = expense) <> 0
    or (select total_amount from public.get_daily_expense_totals('2026-12-10') where category_id = category) <> '0.30'
  then raise exception 'Rejected correction changed expense state'; end if;

  if public.correct_expense_amount(expense, 0, '0.40', ' Receipt amount corrected ', correction_submission, gen_random_uuid()) <> expense
    or public.correct_expense_amount(expense, 0, '0.400', 'Receipt amount corrected', correction_submission, gen_random_uuid()) <> expense
  then raise exception 'Correction or unchanged replay returned a different expense'; end if;

  perform set_config('request.jwt.claims', '{"sub":"d5000000-0000-4000-8000-000000000002"}', true);
  if public.record_expense(category, '0.100', '2026-12-10', 'Cash', original_submission, gen_random_uuid(), 'Repairs') <> expense
  then raise exception 'Original expense replay no longer works after correction'; end if;

  perform set_config('request.jwt.claims', '{"sub":"d5000000-0000-4000-8000-000000000001"}', true);
  begin
    perform public.correct_expense_amount(expense, 0, '0.50', 'Stale correction', gen_random_uuid(), gen_random_uuid());
    raise exception 'Stale correction overwrote a newer correction';
  exception when sqlstate 'P0409' then null;
  end;
  begin
    perform public.correct_expense_amount(expense, 0, '0.50', 'Receipt amount corrected', correction_submission, gen_random_uuid());
    raise exception 'Changed correction replay overwrote the original correction';
  exception when sqlstate 'P0409' then null;
  end;

  select * into strict report from public.get_spending_report('2026-12-10', '2026-12-10', 'expense:' || category, 0);
  if (select total_amount from public.get_daily_expense_totals('2026-12-10') where category_id = category) <> '0.60'
    or not exists (select 1 from public.expense_history where id = expense and amount = '0.40'
      and original_amount = '0.10' and correction_version = 1 and payment_method = 'Cash' and remarks = 'Repairs')
    or report.total_amount <> '0.60' or report.entry_count <> '2'
    or not (report.entries @> jsonb_build_array(jsonb_build_object('record_id', expense, 'amount', '0.40')))
    or (select count(*) from public.audit_events where target_id = expense::text and action = 'expense.amount.corrected') <> 1
    or (select count(*) from public.audit_events where target_id = expense::text and action = 'expense.recorded') <> 1
    or not exists (select 1 from public.audit_events where target_id = expense::text and action = 'expense.amount.corrected'
      and actor_id = auth.uid() and (metadata->>'previousAmount')::numeric = 0.10
      and (metadata->>'amount')::numeric = 0.40 and metadata->>'reason' = 'Receipt amount corrected')
    or (select amount from public.expenses where id = expense) <> 0.10
  then raise exception 'Corrected amount, exact reports, original replay or audit trail did not reconcile'; end if;

  perform public.correct_expense_amount(expense, 1, '0.30', 'Final receipt verified', gen_random_uuid(), gen_random_uuid());
  if public.correct_expense_amount(expense, 0, '0.400', 'Receipt amount corrected', correction_submission, gen_random_uuid()) <> expense
  then raise exception 'Earlier unchanged correction replay failed after a later version'; end if;
  if (select correction_version from public.expenses where id = expense) <> 2
    or (select total_amount from public.get_daily_expense_totals('2026-12-10') where category_id = category) <> '0.50'
    or (select count(*) from public.audit_events where target_id = expense::text and action = 'expense.amount.corrected') <> 2
    or not exists (select 1 from public.audit_events where target_id = expense::text and action = 'expense.amount.corrected'
      and (metadata->>'previousAmount')::numeric = 0.40 and (metadata->>'amount')::numeric = 0.30)
  then raise exception 'Second correction did not use the previous effective amount'; end if;

  perform set_config('request.jwt.claims', '{"sub":"d5000000-0000-4000-8000-000000000003"}', true);
  select * into strict report from public.get_spending_report('2026-12-10', '2026-12-10', '', 0);
  if exists (select 1 from public.expenses where id = expense)
    or exists (select 1 from public.expense_history where id = expense)
    or exists (select 1 from public.get_daily_expense_totals('2026-12-10'))
    or report.entry_count <> '0' or report.total_amount <> '0'
  then raise exception 'Create-only access disclosed corrected financial records'; end if;
end;
$$;

select 'ok 1 - admin expense amount corrections preserve originals, replay, versions, exact reports, RLS and audit';
rollback;
