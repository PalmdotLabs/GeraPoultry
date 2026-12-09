begin;
select '1..1';

insert into auth.users (id, email) values
  ('d6000000-0000-4000-8000-000000000001', 'medicine-correction-admin@example.test'),
  ('d6000000-0000-4000-8000-000000000002', 'medicine-correction-employee@example.test'),
  ('d6000000-0000-4000-8000-000000000003', 'medicine-correction-creator@example.test');
insert into public.roles (code, name) values
  ('medicine_correction_employee', 'Medicine correction test employee'),
  ('medicine_correction_creator', 'Medicine correction test creator');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where (r.code = 'medicine_correction_employee'
    and p.code in ('admin.access', 'purchases.read', 'purchases.create'))
  or (r.code = 'medicine_correction_creator' and p.code = 'purchases.create');
insert into public.user_roles (user_id, role_id)
select u.id, r.id from (values
  ('d6000000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('d6000000-0000-4000-8000-000000000002'::uuid, 'medicine_correction_employee'),
  ('d6000000-0000-4000-8000-000000000003'::uuid, 'medicine_correction_creator')
) u(id, code) join public.roles r on r.code = u.code;

set local role authenticated;
do $$
declare
  medicine uuid;
  vaccine uuid;
  supplier uuid;
  medicine_receipt uuid;
  vaccine_receipt uuid;
  medicine_original_submission uuid := gen_random_uuid();
  vaccine_original_submission uuid := gen_random_uuid();
  medicine_correction_submission uuid := gen_random_uuid();
  vaccine_correction_submission uuid := gen_random_uuid();
  report record;
begin
  perform set_config('request.jwt.claims', '{"sub":"d6000000-0000-4000-8000-000000000001"}', true);
  supplier := public.save_ingredient_purchase_setup('supplier', 'Medicine correction test supplier', gen_random_uuid());
  medicine := public.create_medicine('Medicine correction test item', gen_random_uuid());
  vaccine := public.create_vaccine('Medicine correction test vaccine', gen_random_uuid());

  perform set_config('request.jwt.claims', '{"sub":"d6000000-0000-4000-8000-000000000002"}', true);
  medicine_receipt := public.record_medicine_purchase(medicine, 'medicine', supplier, '2026-12-10', '12.50', medicine_original_submission, gen_random_uuid(), '2.5');
  vaccine_receipt := public.record_medicine_purchase(vaccine, 'vaccine', supplier, '2026-12-10', '16.00', vaccine_original_submission, gen_random_uuid());
  begin
    perform public.correct_medicine_purchase_cost(medicine_receipt, 0, '14.00', 'Employee correction', gen_random_uuid(), gen_random_uuid());
    raise exception 'Employee corrected a medicine purchase';
  exception when insufficient_privilege then null;
  end;
  begin
    perform farm_private.correct_medicine_purchase_cost(medicine_receipt, 0, '14.00', 'Employee correction', gen_random_uuid(), gen_random_uuid());
    raise exception 'Employee bypassed the public purchase correction wrapper';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.medicine_purchases set corrected_purchase_cost = 14 where id = medicine_receipt;
    raise exception 'Employee received a direct purchase write grant';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', '{"sub":"d6000000-0000-4000-8000-000000000001"}', true);
  begin
    perform public.correct_medicine_purchase_cost(gen_random_uuid(), 0, '14.00', 'Missing receipt', gen_random_uuid(), gen_random_uuid());
    raise exception 'Correction accepted a missing purchase';
  exception when sqlstate 'P0404' then null;
  end;
  begin
    perform public.correct_medicine_purchase_cost(medicine_receipt, 0, '12.500', 'Same cost', gen_random_uuid(), gen_random_uuid());
    raise exception 'Correction accepted the current purchase cost';
  exception when invalid_parameter_value then null;
  end;
  if (select correction_version from public.medicine_purchases where id = medicine_receipt) <> 0
    or (select total_amount from public.get_spending_report('2026-12-10', '2026-12-10', '', 0)) <> '28.50'
  then raise exception 'Rejected correction changed purchase state'; end if;

  if public.correct_medicine_purchase_cost(medicine_receipt, 0, '14.00', ' Supplier invoice corrected ', medicine_correction_submission, gen_random_uuid()) <> medicine_receipt
    or public.correct_medicine_purchase_cost(medicine_receipt, 0, '14.000', 'Supplier invoice corrected', medicine_correction_submission, gen_random_uuid()) <> medicine_receipt
    or public.correct_medicine_purchase_cost(vaccine_receipt, 0, '0.00', 'Supplier credit note', vaccine_correction_submission, gen_random_uuid()) <> vaccine_receipt
    or public.correct_medicine_purchase_cost(vaccine_receipt, 0, '0.000', 'Supplier credit note', vaccine_correction_submission, gen_random_uuid()) <> vaccine_receipt
  then raise exception 'Medicine/vaccine correction or unchanged replay failed'; end if;

  perform set_config('request.jwt.claims', '{"sub":"d6000000-0000-4000-8000-000000000002"}', true);
  if public.record_medicine_purchase(medicine, 'medicine', supplier, '2026-12-10', '12.500', medicine_original_submission, gen_random_uuid(), '2.50') <> medicine_receipt
    or public.record_medicine_purchase(vaccine, 'vaccine', supplier, '2026-12-10', '16.000', vaccine_original_submission, gen_random_uuid()) <> vaccine_receipt
  then raise exception 'Original purchase replay no longer works after correction'; end if;

  perform set_config('request.jwt.claims', '{"sub":"d6000000-0000-4000-8000-000000000001"}', true);
  begin
    perform public.correct_medicine_purchase_cost(medicine_receipt, 0, '15.00', 'Stale correction', gen_random_uuid(), gen_random_uuid());
    raise exception 'Stale purchase correction overwrote a newer correction';
  exception when sqlstate 'P0409' then null;
  end;
  begin
    perform public.correct_medicine_purchase_cost(medicine_receipt, 0, '15.00', 'Supplier invoice corrected', medicine_correction_submission, gen_random_uuid());
    raise exception 'Changed purchase correction replay overwrote the original correction';
  exception when sqlstate 'P0409' then null;
  end;

  select * into strict report from public.get_spending_report('2026-12-10', '2026-12-10', '', 0);
  if not exists (select 1 from public.medicine_purchase_history where id = medicine_receipt
      and item_type = 'Medicine' and quantity = '2.5' and purchase_cost = '14.00'
      and original_purchase_cost = '12.50' and correction_version = 1)
    or not exists (select 1 from public.medicine_purchase_history where id = vaccine_receipt
      and item_type = 'Vaccine' and quantity is null and purchase_cost = '0.00'
      and original_purchase_cost = '16.00' and correction_version = 1)
    or report.total_amount <> '14.00' or report.entry_count <> '2'
    or not (report.entries @> jsonb_build_array(jsonb_build_object('record_id', medicine_receipt, 'record_type', 'medicine', 'amount', '14.00')))
    or not (report.entries @> jsonb_build_array(jsonb_build_object('record_id', vaccine_receipt, 'record_type', 'vaccine', 'amount', '0.00')))
    or (select purchase_cost from public.medicine_purchases where id = medicine_receipt) <> 12.50
    or (select purchase_cost from public.medicine_purchases where id = vaccine_receipt) <> 16.00
    or (select count(*) from public.audit_events where target_id = medicine_receipt::text and action = 'medicine.purchase.cost.corrected') <> 1
    or (select count(*) from public.audit_events where target_id = vaccine_receipt::text and action = 'medicine.purchase.cost.corrected') <> 1
    or (select count(*) from public.audit_events where target_id in (medicine_receipt::text, vaccine_receipt::text) and action = 'medicine.purchase.recorded') <> 2
    or not exists (select 1 from public.audit_events where target_id = vaccine_receipt::text
      and action = 'medicine.purchase.cost.corrected' and actor_id = auth.uid()
      and metadata->>'itemType' = 'vaccine' and (metadata->>'previousPurchaseCost')::numeric = 16.00
      and (metadata->>'purchaseCost')::numeric = 0 and metadata->>'reason' = 'Supplier credit note')
  then raise exception 'Corrected medicine/vaccine costs, exact reports, original replay or audit did not reconcile'; end if;

  perform public.correct_medicine_purchase_cost(medicine_receipt, 1, '15.00', 'Final supplier invoice', gen_random_uuid(), gen_random_uuid());
  if public.correct_medicine_purchase_cost(medicine_receipt, 0, '14.000', 'Supplier invoice corrected', medicine_correction_submission, gen_random_uuid()) <> medicine_receipt
  then raise exception 'Earlier unchanged purchase correction replay failed after a later version'; end if;
  if (select correction_version from public.medicine_purchases where id = medicine_receipt) <> 2
    or (select total_amount from public.get_spending_report('2026-12-10', '2026-12-10', '', 0)) <> '15.00'
    or not exists (select 1 from public.audit_events where target_id = medicine_receipt::text
      and action = 'medicine.purchase.cost.corrected' and (metadata->>'previousPurchaseCost')::numeric = 14.00
      and (metadata->>'purchaseCost')::numeric = 15.00)
  then raise exception 'Second purchase correction did not use the previous effective cost'; end if;

  perform set_config('request.jwt.claims', '{"sub":"d6000000-0000-4000-8000-000000000003"}', true);
  select * into strict report from public.get_spending_report('2026-12-10', '2026-12-10', '', 0);
  if exists (select 1 from public.medicine_purchases where id in (medicine_receipt, vaccine_receipt))
    or exists (select 1 from public.medicine_purchase_history where id in (medicine_receipt, vaccine_receipt))
    or report.entry_count <> '0' or report.total_amount <> '0'
  then raise exception 'Create-only access disclosed corrected purchase records'; end if;
end;
$$;

select 'ok 1 - shared medicine/vaccine cost corrections preserve originals, replay, versions, exact reports, RLS and audit';
rollback;
