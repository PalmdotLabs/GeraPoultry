begin;
select '1..1';

insert into auth.users (id,email) values
  ('d7000000-0000-4000-8000-000000000001','egg-move-admin@example.test'),
  ('d7000000-0000-4000-8000-000000000002','egg-move-reader@example.test'),
  ('d7000000-0000-4000-8000-000000000008','egg-move-clerk@example.test');
insert into public.roles (code,name) values ('egg_move_test_reader','Egg stock test reader'), ('egg_move_test_clerk','Egg stock movement clerk');
insert into public.role_permissions (role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where (r.code='egg_move_test_reader' and p.code='eggs.stock.read')
   or (r.code='egg_move_test_clerk' and p.code='eggs.stock.move');
insert into public.user_roles (user_id,role_id)
select f.user_id,r.id from (values
  ('d7000000-0000-4000-8000-000000000001'::uuid,'admin'),
  ('d7000000-0000-4000-8000-000000000002'::uuid,'egg_move_test_reader'),
  ('d7000000-0000-4000-8000-000000000008'::uuid,'egg_move_test_clerk')
) f(user_id,code) join public.roles r on r.code=f.code;
insert into public.sheds (id,name) values ('d7000000-0000-4000-8000-000000000003','Cold storage test shed');
insert into public.egg_grades (id,name) values
  ('d7000000-0000-4000-8000-000000000004','Cold storage test grade'),
  ('d7000000-0000-4000-8000-000000000005','Cold storage dirty test grade');

insert into public.cold_storage_locations(id,name) values ('d7000000-0000-4000-8000-000000000009', 'Cold storage test facility');

set local role authenticated;
do $$
declare
  facility_id uuid := 'd7000000-0000-4000-8000-000000000009';
  other_location uuid;
  shed uuid := 'd7000000-0000-4000-8000-000000000003';
  grade uuid := 'd7000000-0000-4000-8000-000000000004';
  dirty_grade uuid := 'd7000000-0000-4000-8000-000000000005';
  submission uuid := gen_random_uuid();
  stored uuid;
begin
  perform set_config('request.jwt.claims','{"sub":"d7000000-0000-4000-8000-000000000001"}',true);
  insert into public.cold_storage_locations(name) values ('Second test facility') returning id into other_location;
  begin
    insert into public.cold_storage_locations(name) values ('SECOND test facility');
    raise exception 'Case-insensitive duplicate facility name accepted';
  exception when unique_violation then null;
  end;
  perform public.record_egg_purchase(grade,'Cold test supplier','2026-11-27',80,'240',gen_random_uuid(),gen_random_uuid());
  perform public.record_egg_collection('2026-11-26',shed,'AM',grade,20,10,0,gen_random_uuid(),gen_random_uuid(),null);

  stored := public.record_egg_storage_movement(grade,'2026-11-27','store',30,false,submission,gen_random_uuid(),facility_id);
  if public.record_egg_storage_movement(grade,'2026-11-27','store',30,false,submission,gen_random_uuid(),facility_id) <> stored
    or not exists (select 1 from public.egg_storage_movements where id=stored and farm_count=20 and egg_count=30) then
    raise exception 'Replay changed the movement or allocation did not use oldest receipt first';
  end if;
  begin
    perform public.record_egg_storage_movement(grade,'2026-11-27','store',31,false,submission,gen_random_uuid(),facility_id);
    raise exception 'Changed replay accepted';
  exception when sqlstate 'P0409' then null;
  end;
  if not exists (select 1 from public.get_egg_storage_stock() where grade_id=grade and location='cold'
      and stock_count='30' and farm_good_count='20' and purchased_count='10') then
    raise exception 'Cold stock after initial move is incorrect';
  end if;
  begin
    perform public.record_egg_storage_movement(grade,'2026-11-27','recover',31,false,gen_random_uuid(),gen_random_uuid(),facility_id);
    raise exception 'Recovery beyond the cold balance accepted';
  exception when sqlstate 'P0409' then null;
  end;
  perform public.record_egg_storage_movement(grade,'2026-11-27','recover',10,false,gen_random_uuid(),gen_random_uuid(),facility_id);
  if not exists (select 1 from public.get_egg_storage_stock() where grade_id=grade and location='available'
      and stock_count='80' and farm_good_count='10' and purchased_count='70')
    or not exists (select 1 from public.get_egg_storage_stock() where grade_id=grade and location='cold'
      and stock_count='20' and farm_good_count='10' and purchased_count='10')
    or (select count(*) from public.egg_storage_movements where grade_id=grade) <> 2 then
    raise exception 'Balances, source mix or shortage rollback are incorrect';
  end if;

  perform public.record_egg_storage_movement(grade,'2026-11-27','store',50,false,gen_random_uuid(),gen_random_uuid(),other_location);
  begin
    perform public.record_egg_storage_movement(grade,'2026-11-27','store',30,false,submission,gen_random_uuid(),other_location);
    raise exception 'Retry with a different facility accepted';
  exception when sqlstate 'P0409' then null;
  end;
  if not exists (select 1 from public.get_egg_stock_by_location() where location_id=facility_id
      and grade_id=grade and stock_count='20' and farm_good_count='10' and purchased_count='10')
    or not exists (select 1 from public.get_egg_stock_by_location() where location_id=other_location
      and grade_id=grade and stock_count='50' and farm_good_count='10' and purchased_count='40')
    or not exists (select 1 from public.get_egg_stock_by_location() where location_id is null
      and grade_id=grade and stock_count='30') then
    raise exception 'Location breakdown or available balance is incorrect';
  end if;
  begin
    perform public.record_egg_storage_movement(grade,'2026-11-27','recover',21,false,gen_random_uuid(),gen_random_uuid(),facility_id);
    raise exception 'Recovery drew stock from the other facility';
  exception when sqlstate 'P0409' then null;
  end;
  update public.cold_storage_locations set name = 'Renamed test facility', is_active = false where id=other_location;
  begin
    perform public.record_egg_storage_movement(grade,'2026-11-27','store',1,false,gen_random_uuid(),gen_random_uuid(),other_location);
    raise exception 'Send to a deactivated location accepted';
  exception when sqlstate 'P0409' then null;
  end;
  perform public.record_egg_storage_movement(grade,'2026-11-27','recover',5,false,gen_random_uuid(),gen_random_uuid(),other_location);
  if not exists (select 1 from public.get_egg_saleable_stock()
      where grade_id=grade and available_eggs='35') then
    raise exception 'Recovered eggs are missing from farm saleable stock';
  end if;
  update public.cold_storage_locations set is_active = true where id=other_location;

  perform public.set_egg_stock_inclusion(true,gen_random_uuid());
  perform public.record_egg_collection('2026-11-26',shed,'AM',dirty_grade,5,4,7,gen_random_uuid(),gen_random_uuid(),null);
  perform public.record_egg_storage_movement(dirty_grade,'2026-11-27','store',12,false,gen_random_uuid(),gen_random_uuid(),facility_id);
  perform public.set_egg_stock_inclusion(false,gen_random_uuid());
  if not exists (select 1 from public.get_egg_storage_stock() where grade_id=dirty_grade and location='cold'
      and stock_count='5' and farm_dirty_count='7') then
    raise exception 'Toggling inclusion changed physical balance or failed to change counted stock';
  end if;
  begin
    perform public.record_egg_storage_movement(dirty_grade,'2026-11-27','recover',6,false,gen_random_uuid(),gen_random_uuid(),facility_id);
    raise exception 'Counted-stock recovery consumed separately counted eggs';
  exception when sqlstate 'P0409' then null;
  end;
  perform public.record_egg_storage_movement(dirty_grade,'2026-11-27','recover',7,true,gen_random_uuid(),gen_random_uuid(),facility_id);
  if not exists (select 1 from public.get_egg_storage_stock() where grade_id=dirty_grade and location='available'
      and stock_count='0' and farm_dirty_count='7') then
    raise exception 'Separately counted eggs were not recoverable';
  end if;
  if (select count(*) from public.audit_events where target_id=stored::text and action='egg.storage.moved' and metadata->>'locationId'=facility_id::text) <> 1 then
    raise exception 'Expected one audit event for the retry-safe movement';
  end if;

  perform set_config('request.jwt.claims','{"sub":"d7000000-0000-4000-8000-000000000002"}',true);
  if not exists (select 1 from public.egg_storage_movements where id=stored) then
    raise exception 'Stock reader cannot see movement history';
  end if;
  begin
    perform public.record_egg_storage_movement(grade,'2026-11-27','store',1,false,gen_random_uuid(),gen_random_uuid(),facility_id);
    raise exception 'Stock reader posted a movement';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims','{"sub":"d7000000-0000-4000-8000-000000000008"}',true);
  if not exists (select 1 from public.cold_storage_locations where id=other_location and name='Renamed test facility' and is_active)
    or exists (select 1 from public.egg_storage_movements where id=stored) then
    raise exception 'Movement clerk facility selection or history isolation is incorrect';
  end if;
  begin
    perform public.get_egg_stock_by_location();
    raise exception 'Movement clerk read stock without stock read permission';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.cold_storage_locations(name) values ('Unauthorized facility');
    raise exception 'Movement clerk created a location';
  exception when insufficient_privilege then null;
  end;
  update public.cold_storage_locations set is_active = false where id=other_location;
  if found then
    raise exception 'Movement clerk updated a location';
  end if;
  perform public.record_egg_storage_movement(grade,'2026-11-27','store',1,false,gen_random_uuid(),gen_random_uuid(),other_location);
end;
$$;
reset role;
do $$
begin
  if not exists (select 1 from farm_private.egg_storage_allocations a join public.egg_purchases p on p.id=a.purchase_id
      where p.source_name='Cold test supplier' and a.cold_delta=10)
    or not exists (select 1 from farm_private.egg_storage_allocations a join public.egg_collections c on c.id=a.collection_id
      where c.grade_id='d7000000-0000-4000-8000-000000000004' and a.cold_delta=-10) then
    raise exception 'Original farm and purchase receipts are not traceable';
  end if;
end;
$$;
select 'ok 1 - cold storage, recovery, FIFO provenance, dirty egg separation, replay, audit and permissions';
rollback;
