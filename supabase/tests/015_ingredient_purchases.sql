begin;
select '1..1';

insert into auth.users (id, email) values
  ('d2000000-0000-4000-8000-000000000001', 'purchases-admin@example.test'),
  ('d2000000-0000-4000-8000-000000000002', 'purchases-recorder@example.test'),
  ('d2000000-0000-4000-8000-000000000003', 'purchases-reader@example.test');
insert into public.roles (code, name) values
  ('purchase_test_recorder', 'Test purchase recorder'),
  ('purchase_test_reader', 'Test purchase reader');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where (r.code = 'purchase_test_recorder' and p.code = 'purchases.create')
  or (r.code = 'purchase_test_reader' and p.code = 'purchases.read');
insert into public.user_roles (user_id, role_id)
select f.user_id, r.id from (values
  ('d2000000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('d2000000-0000-4000-8000-000000000002'::uuid, 'purchase_test_recorder'),
  ('d2000000-0000-4000-8000-000000000003'::uuid, 'purchase_test_reader')
) f(user_id, code) join public.roles r on r.code = f.code;

set local role authenticated;
do $$
declare
  supplier uuid;
  ingredient uuid;
  purchase uuid;
  submission uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claims','{"sub":"d2000000-0000-4000-8000-000000000001"}',true);
  supplier := public.save_ingredient_purchase_setup('supplier','Receipt Test Supplier',gen_random_uuid());
  ingredient := public.save_ingredient_purchase_setup('ingredient','Receipt Test Corn',gen_random_uuid(),'25.5');
  if not exists (select 1 from public.feed_ingredient_stock where id = ingredient and low_stock and quantity_kg = '0') then
    raise exception 'Expected empty stock to fall below configured threshold';
  end if;

  perform set_config('request.jwt.claims','{"sub":"d2000000-0000-4000-8000-000000000002"}',true);
  if not exists (select 1 from public.suppliers where id = supplier)
    or not exists (select 1 from public.feed_ingredients where id = ingredient) then
    raise exception 'Recorder cannot resolve purchase master data';
  end if;
  begin
    perform public.save_ingredient_purchase_setup('supplier','Unauthorized Supplier',gen_random_uuid());
    raise exception 'Recorder modified master data';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.record_ingredient_purchase(ingredient,supplier,'2026-11-27','25.75',null,submission,gen_random_uuid());
    raise exception 'Purchase accepted missing cost';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.record_ingredient_purchase(ingredient,null,'2026-11-27','25.75','345.987',submission,gen_random_uuid());
    raise exception 'Purchase accepted missing supplier';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.record_ingredient_purchase(ingredient,supplier,'2026-11-27','0','345.987',submission,gen_random_uuid());
    raise exception 'Purchase accepted zero quantity';
  exception when invalid_parameter_value then null;
  end;

  purchase := public.record_ingredient_purchase(ingredient,supplier,'2026-11-27','25.75','345.987',submission,gen_random_uuid());
  if public.record_ingredient_purchase(ingredient,supplier,'2026-11-27','25.750','345.987',submission,gen_random_uuid()) <> purchase then
    raise exception 'Replay changed the purchase ID';
  end if;
  begin
    perform public.record_ingredient_purchase(ingredient,supplier,'2026-11-27','26','345.987',submission,gen_random_uuid());
    raise exception 'Changed replay was accepted';
  exception when sqlstate 'P0409' then null;
  end;
  if exists (select 1 from public.ingredient_purchase_history) or exists (select 1 from public.feed_ingredient_stock) then
    raise exception 'Create-only access exposed purchase or stock details';
  end if;

  perform set_config('request.jwt.claims','{"sub":"d2000000-0000-4000-8000-000000000003"}',true);
  if not exists (select 1 from public.feed_ingredient_stock where id = ingredient and not low_stock and quantity_kg = '25.75')
    or not exists (select 1 from public.ingredient_purchase_history where id = purchase and purchase_cost = '345.987') then
    raise exception 'Purchase stock and exact recorded cost did not reconcile';
  end if;
  begin
    perform public.record_ingredient_purchase(ingredient,supplier,'2026-11-27','25.75','345.987',gen_random_uuid(),gen_random_uuid());
    raise exception 'Reader recorded a purchase';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims','{"sub":"d2000000-0000-4000-8000-000000000001"}',true);
  if (select count(*) from public.audit_events where target_id = purchase::text
      and action = 'ingredient.purchase.recorded' and actor_id = 'd2000000-0000-4000-8000-000000000002') <> 1 then
    raise exception 'Purchase audit event did not reconcile';
  end if;
end;
$$;

select 'ok 1 - supplier and cost validation, ingredient stock, permissions, retries and audit';
rollback;
