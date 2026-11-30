begin;
select '1..1';

insert into auth.users (id, email)
values ('d0000000-0000-4000-8000-000000000001', 'movement-admin@example.test'),
  ('d0000000-0000-4000-8000-000000000002', 'movement-reader@example.test');
insert into public.roles (code, name) values ('movement_test_reader', 'Movement reader');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'movement_test_reader' and p.code = 'flocks.read';
insert into public.user_roles (user_id, role_id)
select f.user_id, r.id from (values
  ('d0000000-0000-4000-8000-000000000001'::uuid, 'admin'),
  ('d0000000-0000-4000-8000-000000000002'::uuid, 'movement_test_reader')
) f(user_id, code) join public.roles r on r.code = f.code;

insert into public.breeds (id,name) values ('d0000000-0000-4000-8000-000000000003', 'Movement test breed');
insert into public.sheds (id,name) values
  ('d0000000-0000-4000-8000-000000000004', 'Movement source'),
  ('d0000000-0000-4000-8000-000000000005', 'Movement destination');

set local role authenticated;
do $$
declare
  batch uuid;
  breed uuid := 'd0000000-0000-4000-8000-000000000003';
  origin uuid := 'd0000000-0000-4000-8000-000000000004';
  destination uuid := 'd0000000-0000-4000-8000-000000000005';
  receipt uuid := gen_random_uuid();
  submission uuid := gen_random_uuid();
  placements jsonb := jsonb_build_array(jsonb_build_object('shedId',origin,'birdCount',100));
  movement uuid;
begin
  perform set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000001"}',true);
  batch := public.register_flock('MOVEMENT-TEST',breed,'2026-11-27',0,'days',100,placements,receipt,gen_random_uuid());

  begin
    perform public.record_flock_movement(batch,origin,origin,'2026-11-27',1,submission,gen_random_uuid());
    raise exception 'Expected same-shed move to fail';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.record_flock_movement(batch,origin,destination,'2026-11-27',101,submission,gen_random_uuid());
    raise exception 'Expected excess move to roll back';
  exception when sqlstate 'P0410' then null;
  end;
  if exists (select 1 from public.flock_placements where flock_id=batch and shed_id=destination) then
    raise exception 'Rejected move created a placement';
  end if;

  movement := public.record_flock_movement(batch,origin,destination,'2026-11-27',35,submission,gen_random_uuid());
  if public.record_flock_movement(batch,origin,destination,'2026-11-27',35,submission,gen_random_uuid()) is distinct from movement then
    raise exception 'Expected same movement on retry';
  end if;
  begin
    perform public.record_flock_movement(batch,origin,destination,'2026-11-27',36,submission,gen_random_uuid());
    raise exception 'Expected changed retry to conflict';
  exception when sqlstate 'P0409' then null;
  end;

  if public.register_flock('MOVEMENT-TEST',breed,'2026-11-27',0,'days',100,placements,receipt,gen_random_uuid()) is distinct from batch then
    raise exception 'New destination changed arrival replay';
  end if;

  perform set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000002"}',true);
  if (select count(id) from public.flock_movements where flock_id=batch) <> 1
    or not exists (select 1 from public.flock_placements where flock_id=batch and shed_id=origin and bird_count=100 and live_bird_count=65)
    or not exists (select 1 from public.flock_placements where flock_id=batch and shed_id=destination and bird_count=0 and live_bird_count=35) then
    raise exception 'Expected 65/35 split, intact original allocation and one movement';
  end if;
  begin
    perform public.record_flock_movement(batch,destination,origin,'2026-11-27',1,gen_random_uuid(),gen_random_uuid());
    raise exception 'Expected reader to be denied';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims','{"sub":"d0000000-0000-4000-8000-000000000001"}',true);
  if (select count(*) from public.audit_events where action='flock.movement.recorded' and target_id=movement::text
      and actor_id='d0000000-0000-4000-8000-000000000001') <> 1 then
    raise exception 'Expected one attributed movement audit event';
  end if;
  perform public.record_flock_movement(batch,destination,origin,'2026-11-27',15,gen_random_uuid(),gen_random_uuid());
  if not exists (select 1 from public.flock_placements where flock_id=batch and shed_id=origin and bird_count=100 and live_bird_count=80)
    or not exists (select 1 from public.flock_placements where flock_id=batch and shed_id=destination and bird_count=0 and live_bird_count=20) then
    raise exception 'Expected movement into an existing placement to conserve birds';
  end if;
end;
$$;
select 'ok 1 - movement conservation, new and existing sheds, permissions, rollback, replay and audit';
rollback;
