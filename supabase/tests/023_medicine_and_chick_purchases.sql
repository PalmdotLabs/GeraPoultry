begin;
select '1..1';

insert into auth.users(id,email) values
  ('da000000-0000-4000-8000-000000000001','other-purchase-admin@example.test'),
  ('da000000-0000-4000-8000-000000000002','other-purchase-reader@example.test'),
  ('da000000-0000-4000-8000-000000000003','other-purchase-writer@example.test');
insert into public.roles(code,name) values ('other_purchase_reader','Purchase reader'),('other_purchase_writer','Purchase writer');
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where (r.code='other_purchase_reader' and p.code='purchases.read')
   or (r.code='other_purchase_writer' and p.code='purchases.create');
insert into public.user_roles(user_id,role_id)
select f.user_id,r.id from (values
  ('da000000-0000-4000-8000-000000000001'::uuid,'admin'),
  ('da000000-0000-4000-8000-000000000002'::uuid,'other_purchase_reader'),
  ('da000000-0000-4000-8000-000000000003'::uuid,'other_purchase_writer')
) f(user_id,code) join public.roles r on r.code=f.code;
insert into public.breeds(id,name) values ('da000000-0000-4000-8000-000000000004','Purchase test breed');
insert into public.sheds(id,name) values ('da000000-0000-4000-8000-000000000005','Purchase test shed');

set local role authenticated;
do $$
declare
  breed uuid := 'da000000-0000-4000-8000-000000000004';
  placement jsonb := '[{"shedId":"da000000-0000-4000-8000-000000000005","birdCount":20}]';
  medicine uuid;
  vaccine uuid;
  supplier uuid;
  medicine_receipt uuid;
  vaccine_receipt uuid;
  new_flock uuid;
  old_flock uuid;
  linked uuid;
  submit uuid := gen_random_uuid();
  link_submit uuid := gen_random_uuid();
begin
  perform set_config('request.jwt.claims','{"sub":"da000000-0000-4000-8000-000000000001"}',true);
  supplier:=public.save_ingredient_purchase_setup('supplier','Purchase test supplier',gen_random_uuid());
  medicine:=public.create_medicine('Purchase test medicine',gen_random_uuid());
  vaccine:=public.create_vaccine('Purchase test vaccine',gen_random_uuid());
  medicine_receipt:=public.record_medicine_purchase(medicine,'medicine',supplier,'2026-11-26','12.50',submit,gen_random_uuid(),'2.5');
  if public.record_medicine_purchase(medicine,'medicine',supplier,'2026-11-26','12.500',submit,gen_random_uuid(),'2.50')<>medicine_receipt then
    raise exception 'Medicine retry created a second purchase';
  end if;
  vaccine_receipt:=public.record_medicine_purchase(vaccine,'vaccine',supplier,'2026-11-26','16.00',gen_random_uuid(),gen_random_uuid());
  if not exists (select 1 from public.medicine_purchase_history where id=medicine_receipt and item_type='Medicine'
      and quantity='2.5' and purchase_cost='12.50')
    or not exists (select 1 from public.medicine_purchase_history where id=vaccine_receipt and item_type='Vaccine'
      and quantity is null and purchase_cost='16.00') then
    raise exception 'Medicine/vaccine entries did not retain type, quantity or cost';
  end if;

  begin
    perform public.register_flock_with_purchase('PURCHASE-QA-invalid',breed,'2026-11-27',0,'days',20,placement,
      gen_random_uuid(),'2026-11-26','100',gen_random_uuid(),gen_random_uuid(),'Chicks');
    raise exception 'Bad supplier accepted';
  exception when sqlstate 'P0404' then null;
  end;
  if exists (select 1 from public.flocks where batch_code='PURCHASE-QA-invalid') then
    raise exception 'A failed purchase left an orphan flock';
  end if;

  new_flock:=public.register_flock_with_purchase('PURCHASE-QA-linked',breed,'2026-11-27',0,'days',20,placement,
    supplier,'2026-11-26','750.25',submit,gen_random_uuid(),'Ready to lay');
  if public.register_flock_with_purchase('PURCHASE-QA-linked',breed,'2026-11-27',0,'days',20,placement,
    supplier,'2026-11-26','750.250',submit,gen_random_uuid(),'Ready to lay')<>new_flock then
    raise exception 'Combined retry created a second flock';
  end if;
  begin
    perform public.register_flock_with_purchase('PURCHASE-QA-linked',breed,'2026-11-27',0,'days',20,placement,
      supplier,'2026-11-26','750.26',submit,gen_random_uuid(),'Ready to lay');
    raise exception 'Changed purchase replay accepted';
  exception when sqlstate 'P0409' then null;
  end;
  if (select count(*) from public.chick_purchases where flock_id=new_flock)<>1
    or (select count(*) from public.flock_placements where flock_id=new_flock and bird_count=20)<>1
    or (select stage from public.flock_stages where flock_id=new_flock) is distinct from 'Ready to lay'
    or exists (select 1 from public.get_unpurchased_flock_arrivals() where id=new_flock) then
    raise exception 'Arrival, purchased flock and placement did not reconcile';
  end if;

  old_flock:=public.register_flock('PURCHASE-QA-existing',breed,'2026-11-27',0,'days',20,placement,gen_random_uuid(),gen_random_uuid());
  if not exists (select 1 from public.get_unpurchased_flock_arrivals() where id=old_flock) then
    raise exception 'Existing arrival unavailable for purchase linking';
  end if;
  linked:=public.record_chick_purchase(old_flock,supplier,'2026-11-26','775',link_submit,gen_random_uuid());
  if public.record_chick_purchase(old_flock,supplier,'2026-11-26','775.0',link_submit,gen_random_uuid())<>linked then
    raise exception 'Existing flock retry duplicated the purchase';
  end if;
  begin
    perform public.record_chick_purchase(old_flock,supplier,'2026-11-26','775',gen_random_uuid(),gen_random_uuid());
    raise exception 'An arrival received a second purchase';
  exception when sqlstate 'P0409' then null;
  end;
  if (select count(*) from public.audit_events where target_id=linked::text and action='chick.purchase.recorded')<>1
    or (select count(*) from public.audit_events where target_id=new_flock::text and action='flock.registered')<>1 then
    raise exception 'Expected one audit event per recorded action';
  end if;

  perform set_config('request.jwt.claims','{"sub":"da000000-0000-4000-8000-000000000002"}',true);
  if not exists (select 1 from public.get_chick_purchase_history() where flock_id=new_flock and birds_housed=20 and purchase_cost='750.25')
    or exists (select 1 from public.flocks where id=new_flock) then
    raise exception 'Purchase readers received incomplete history or gained access to flock records';
  end if;
  begin
    perform public.record_medicine_purchase(medicine,'medicine',supplier,'2026-11-26','12.50',gen_random_uuid(),gen_random_uuid());
    raise exception 'A purchase reader recorded a purchase';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims','{"sub":"da000000-0000-4000-8000-000000000003"}',true);
  begin
    perform public.record_chick_purchase(new_flock,supplier,'2026-11-26','770',gen_random_uuid(),gen_random_uuid());
    raise exception 'A purchase writer without flock access linked a flock';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select 'ok 1 - medicine and vaccine purchases, atomic flock purchase, existing links, retry and permissions';
rollback;
