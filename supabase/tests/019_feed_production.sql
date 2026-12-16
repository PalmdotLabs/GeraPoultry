begin;
select '1..1';

insert into auth.users (id,email) values
  ('d6000000-0000-4000-8000-000000000001','production-admin@example.test'),
  ('d6000000-0000-4000-8000-000000000002','production-reader@example.test');
insert into public.roles (code,name) values ('feed_production_test_reader','Feed production test reader');
insert into public.role_permissions (role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where r.code='feed_production_test_reader' and p.code='feed.production.read';
insert into public.user_roles (user_id,role_id)
select f.user_id,r.id from (values
  ('d6000000-0000-4000-8000-000000000001'::uuid,'admin'),
  ('d6000000-0000-4000-8000-000000000002'::uuid,'feed_production_test_reader')
) f(user_id,code) join public.roles r on r.code=f.code;

set local role authenticated;
do $$
declare
  maize uuid;
  supplement uuid;
  supplier uuid;
  formula uuid;
  blend uuid;
  batch uuid;
  submission uuid := gen_random_uuid();
  notes jsonb;
begin
  perform set_config('request.jwt.claims','{"sub":"d6000000-0000-4000-8000-000000000001"}',true);
  maize := public.save_ingredient_purchase_setup('ingredient','Production maize',gen_random_uuid(),'75');
  supplement := public.save_ingredient_purchase_setup('ingredient','Production supplement',gen_random_uuid());
  supplier := public.save_ingredient_purchase_setup('supplier','Production supplier',gen_random_uuid());
  perform public.record_ingredient_purchase(maize,supplier,'2026-11-27','100','3000',gen_random_uuid(),gen_random_uuid());
  perform public.record_ingredient_purchase(maize,supplier,'2026-11-27','50','1800',gen_random_uuid(),gen_random_uuid());
  formula := public.record_feed_formula_version('Production Grower','100',
    jsonb_build_array(jsonb_build_object('ingredientId',maize,'quantityKg','100')),gen_random_uuid(),gen_random_uuid());
  blend := public.record_feed_formula_version('Production Blend','3',
    jsonb_build_array(jsonb_build_object('ingredientId',maize,'quantityKg','2'),
      jsonb_build_object('ingredientId',supplement,'quantityKg','1')),gen_random_uuid(),gen_random_uuid());
  if not exists (select from public.estimate_feed_cost(formula,'40') where total_cost='1280.00' and cost_per_kg='32.00')
    or exists (select from public.estimate_feed_cost(blend,'1'))
    or exists (select from public.estimate_feed_cost(formula,'151'))
    or exists (select from public.estimate_feed_cost(formula,'0')) then
    raise exception 'Expected weighted estimate only for feasible positive batches';
  end if;
  batch := public.record_feed_batch(formula,'2026-11-27','40',submission,gen_random_uuid());
  if not exists (select 1 from public.feed_batch_history where id=batch and produced_kg='40'
     and ingredient_cost='1280.00' and cost_per_kg='32.00')
    or not exists (select 1 from public.feed_ingredient_stock where id=maize and quantity_kg='110' and not low_stock)
    or not exists (select 1 from public.finished_feed_stock where name='Production Grower' and quantity_kg='40') then
    raise exception 'Weighted average, ingredient stock or finished stock did not reconcile';
  end if;
  select ingredient_snapshot into notes from public.feed_batches where id=batch;
  if notes->0->>'unitCost' <> '32' then raise exception 'Missing historical rate'; end if;

  begin
    perform public.record_feed_batch(blend,'2026-11-27','10',gen_random_uuid(),gen_random_uuid());
    raise exception 'Shortage accepted';
  exception when sqlstate 'P0409' then null;
  end;
  if exists (select 1 from public.feed_batches where formula_version_id=blend)
    or not exists (select 1 from public.feed_ingredient_stock where id=maize and quantity_kg='110') then
    raise exception 'Shortage changed the stock or created a batch';
  end if;

  perform public.record_ingredient_purchase(maize,supplier,'2026-11-27','10','560',gen_random_uuid(),gen_random_uuid());
  if public.record_feed_batch(formula,'2026-11-27','40.0',submission,gen_random_uuid()) <> batch
    or (select ingredient_snapshot from public.feed_batches where id=batch) <> notes then
    raise exception 'A retry or later receipt changed the existing batch';
  end if;
  begin
    perform public.record_feed_batch(formula,'2026-11-27','41',submission,gen_random_uuid());
    raise exception 'Changed replay accepted';
  exception when sqlstate 'P0409' then null;
  end;
  perform public.record_feed_batch(formula,'2026-11-27','60',gen_random_uuid(),gen_random_uuid());
  if not exists (select 1 from public.feed_batch_history where name='Production Grower' and produced_kg='60' and ingredient_cost='2040.00' and cost_per_kg='34.00')
    or not exists (select 1 from public.feed_ingredient_stock where id=maize and quantity_kg='60' and low_stock) then
    raise exception 'New receipt used historical quantities or the consumption failed';
  end if;
  perform public.record_ingredient_purchase(supplement,supplier,'2026-11-27','5','10',gen_random_uuid(),gen_random_uuid());
  perform public.record_feed_batch(blend,'2026-11-27','10',gen_random_uuid(),gen_random_uuid());
  if (select sum((line->>'quantityKg')::numeric) from public.feed_batches b
      cross join lateral jsonb_array_elements(b.ingredient_snapshot) line where b.formula_version_id=blend) <> 10 then
    raise exception 'Scaled portions do not add up to the batch';
  end if;
  if (select count(*) from public.audit_events where action='feed.batch.recorded' and target_id=batch::text) <> 1 then
    raise exception 'Expected one batch audit entry';
  end if;

  perform set_config('request.jwt.claims','{"sub":"d6000000-0000-4000-8000-000000000002"}',true);
  if exists (select from public.estimate_feed_cost(formula,'1')) then
    raise exception 'A production reader without purchase or entry permissions could estimate costs';
  end if;
  if not exists (select 1 from public.feed_batch_history where id=batch)
    or exists (select 1 from public.feed_ingredient_stock where id=maize) then
    raise exception 'Reader permissions are incorrect';
  end if;
  begin
    perform public.record_feed_batch(formula,'2026-11-27','1',gen_random_uuid(),gen_random_uuid());
    raise exception 'Read-only user posted a batch';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select 'ok 1 - weighted averages, stock posting, shortage rollback, recipe scaling, replay, audit and permissions';
rollback;
