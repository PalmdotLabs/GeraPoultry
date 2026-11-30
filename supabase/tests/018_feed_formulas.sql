begin;
select '1..1';

insert into auth.users (id, email) values
  ('d5000000-0000-4000-8000-000000000001', 'formula-admin@example.test'),
  ('d5000000-0000-4000-8000-000000000002', 'formula-reader@example.test');
insert into public.roles (code, name) values ('formula_test_reader', 'Test formula reader');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'formula_test_reader' and p.code = 'feed.formulas.read';
insert into public.user_roles (user_id, role_id)
select f.user_id, r.id from (values
  ('d5000000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('d5000000-0000-4000-8000-000000000002'::uuid, 'formula_test_reader')
) f(user_id, code) join public.roles r on r.code = f.code;

set local role authenticated;
do $$
declare
  first_ingredient uuid;
  second_ingredient uuid;
  first_line jsonb;
  second_line jsonb;
  later_line jsonb;
  submission uuid := gen_random_uuid();
  first_version uuid;
  second_version uuid;
begin
  perform set_config('request.jwt.claims','{"sub":"d5000000-0000-4000-8000-000000000001"}',true);
  first_ingredient := public.save_ingredient_purchase_setup('ingredient','Formula Test Wheat',gen_random_uuid());
  second_ingredient := public.save_ingredient_purchase_setup('ingredient','Formula Test Millet',gen_random_uuid());
  first_line := jsonb_build_object('ingredientId', first_ingredient, 'quantityKg', '80.25');
  second_line := jsonb_build_object('ingredientId', second_ingredient, 'quantityKg', '19.75');
  later_line := jsonb_build_object('ingredientId', second_ingredient, 'quantityKg', '29.75');
  begin
    perform public.record_feed_formula_version('Grower Test','110',jsonb_build_array(first_line,second_line),submission,gen_random_uuid());
    raise exception 'Accepted recipe where the parts do not add up';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.record_feed_formula_version('Grower Test','160.50',jsonb_build_array(first_line,first_line),submission,gen_random_uuid());
    raise exception 'Accepted duplicate ingredients';
  exception when invalid_parameter_value then null;
  end;

  first_version := public.record_feed_formula_version('Grower Test','100',jsonb_build_array(first_line,second_line),submission,gen_random_uuid());
  if public.record_feed_formula_version('Grower Test','100.000',jsonb_build_array(second_line,first_line),submission,gen_random_uuid()) <> first_version then
    raise exception 'Reordered retry created a formula version';
  end if;
  begin
    perform public.record_feed_formula_version('Grower Test','110',jsonb_build_array(first_line,later_line),submission,gen_random_uuid());
    raise exception 'Changed formula retry was accepted';
  exception when sqlstate 'P0409' then null;
  end;
  second_version := public.record_feed_formula_version('Grower Test','110',jsonb_build_array(first_line,later_line),gen_random_uuid(),gen_random_uuid());

  if (select count(*) from public.audit_events where target_id = first_version::text
    and action = 'feed.formula.version.recorded') <> 1 then
    raise exception 'Expected one formula version audit event';
  end if;
  perform set_config('request.jwt.claims','{"sub":"d5000000-0000-4000-8000-000000000002"}',true);
  if not exists (select 1 from public.feed_formula_history where id = first_version and version = 1 and basis_kg = '100'
      and composition @> '[{"ingredientName":"Formula Test Millet","quantityKg":"19.75"}]')
    or not exists (select 1 from public.feed_formula_history where id = second_version and version = 2 and basis_kg = '110'
      and composition @> '[{"ingredientName":"Formula Test Millet","quantityKg":"29.75"}]') then
    raise exception 'Formula versions did not preserve historical ingredient weights';
  end if;
  begin
    perform public.record_feed_formula_version('Grower Test','110',jsonb_build_array(first_line,later_line),gen_random_uuid(),gen_random_uuid());
    raise exception 'Reader recorded a formula version';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select 'ok 1 - exact recipe weights, immutable versions, history, audit and permissions';
rollback;
