begin;
select '1..1';

insert into auth.users (id, email) values
  ('d3000000-0000-4000-8000-000000000001', 'egg-stock-admin@example.test'),
  ('d3000000-0000-4000-8000-000000000002', 'egg-stock-reader@example.test');
insert into public.roles (code, name) values ('egg_stock_test_reader', 'Test egg stock reader');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'egg_stock_test_reader' and p.code = 'eggs.stock.read';
insert into public.user_roles (user_id, role_id)
select f.user_id, r.id from (values
  ('d3000000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('d3000000-0000-4000-8000-000000000002'::uuid, 'egg_stock_test_reader')
) f(user_id, code) join public.roles r on r.code = f.code;
insert into public.sheds (id,name) values ('d3000000-0000-4000-8000-000000000003', 'Egg stock test shed');
insert into public.egg_grades (id,name) values ('d3000000-0000-4000-8000-000000000004', 'Egg stock test grade');

set local role authenticated;
do $$
declare
  shed uuid := 'd3000000-0000-4000-8000-000000000003';
  grade uuid := 'd3000000-0000-4000-8000-000000000004';
  purchase uuid;
  submission uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claims','{"sub":"d3000000-0000-4000-8000-000000000001"}',true);
  if not (select include_dirty from public.egg_stock_settings where singleton) then
    raise exception 'Expected dirty eggs included by migration default';
  end if;
  perform public.record_egg_collection('2026-11-27',shed,'AM',grade,50,5,15,gen_random_uuid(),gen_random_uuid(),null);
  perform public.record_egg_collection('2026-11-27',shed,'PM',grade,10,2,3,gen_random_uuid(),gen_random_uuid(),null);
  perform public.record_egg_collection('2026-11-26',shed,'PM',grade,1,1,1,gen_random_uuid(),gen_random_uuid(),null);

  purchase := public.record_egg_purchase(grade,'Egg stock test supplier','2026-11-27',30,'120.50',submission,gen_random_uuid());
  if public.record_egg_purchase(grade,'Egg stock test supplier','2026-11-27',30,'120.500',submission,gen_random_uuid()) <> purchase then
    raise exception 'Egg purchase replay did not return the original purchase';
  end if;
  begin
    perform public.record_egg_purchase(grade,'Egg stock test supplier','2026-11-27',30,'121',submission,gen_random_uuid());
    raise exception 'Changed egg purchase replay was accepted';
  exception when sqlstate 'P0409' then null;
  end;
  if not exists (select 1 from public.get_egg_stock() where grade_id = grade and
      farm_good_count = '61' and farm_dirty_count = '19' and purchased_count = '30' and stock_count = '110')
    or not exists (select 1 from public.egg_purchase_history where id = purchase and purchase_cost = '120.50')
  then
    raise exception 'Stock did not include good, dirty and purchased eggs while excluding cracked eggs';
  end if;
  perform public.set_egg_stock_inclusion(false, gen_random_uuid());
  if not exists (select 1 from public.get_egg_stock() where grade_id = grade and stock_count = '91' and farm_dirty_count = '19') then
    raise exception 'Dirty egg setting did not update included stock while retaining its breakdown';
  end if;
  if not exists (select 1 from public.get_daily_egg_production('2026-11-27') where shed_id = shed and grade_id = grade
      and good_egg_count = '60' and cracked_egg_count = '7' and dirty_egg_count = '18' and total_egg_count = '85')
    or exists (select 1 from public.get_daily_egg_production('2026-01-01') where grade_id = grade) then
    raise exception 'Production report did not reconcile shifts, date or quality independently of stock setting';
  end if;
  if (select count(*) from public.audit_events where target_id= purchase::text and action = 'egg.purchase.recorded') <> 1 then
    raise exception 'Expected one purchase audit event';
  end if;

  perform set_config('request.jwt.claims','{"sub":"d3000000-0000-4000-8000-000000000002"}',true);
  if not exists (select 1 from public.get_egg_stock() where grade_id = grade and stock_count = '91')
    or exists (select 1 from public.get_daily_egg_production('2026-11-27'))
    or exists (select 1 from public.egg_purchase_history) then
    raise exception 'Stock read access did not isolate source records and production reports';
  end if;
  begin
    perform public.set_egg_stock_inclusion(true, gen_random_uuid());
    raise exception 'Stock reader changed the dirty egg setting';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select 'ok 1 - egg stock sources, dirty-egg toggle, replay, permissions and production totals';
rollback;
