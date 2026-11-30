insert into public.permissions (code, name, description) values
  ('feed.formulas.read', 'Read feed formulas', 'View current and historical ingredient compositions.'),
  ('feed.formulas.manage', 'Manage feed formulas', 'Record versioned feed formulas.');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'admin' and r.is_system and p.code in ('feed.formulas.read', 'feed.formulas.manage');

create policy feed_ingredients_formula_setup on public.feed_ingredients for select to authenticated
using ((select public.has_permission('feed.formulas.manage')));

create table public.feed_formulas (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120 and name !~ '^[[:space:]]|[[:space:]]$')
);
create unique index feed_formulas_name_unique on public.feed_formulas (lower(name));

create table public.feed_formula_versions (
  id uuid primary key default gen_random_uuid(),
  formula_id uuid not null references public.feed_formulas (id),
  version integer not null check (version > 0),
  basis_kg numeric not null check (basis_kg > 0 and basis_kg < 'Infinity'::numeric),
  composition jsonb not null check (jsonb_typeof(composition) = 'array'),
  created_by uuid not null references public.profiles (id),
  submission_id uuid not null,
  unique (formula_id, version),
  unique (created_by, submission_id)
);

alter table public.feed_formulas enable row level security;
alter table public.feed_formula_versions enable row level security;

revoke all on public.feed_formulas, public.feed_formula_versions from public, anon, authenticated;
grant select on public.feed_formulas to authenticated;
grant select (id, formula_id, version, basis_kg, composition) on public.feed_formula_versions to authenticated;

create policy feed_formulas_read on public.feed_formulas for select to authenticated
using ((select public.has_permission('feed.formulas.read') or public.has_permission('feed.formulas.manage')));
create policy feed_formula_versions_read on public.feed_formula_versions for select to authenticated
using ((select public.has_permission('feed.formulas.read') or public.has_permission('feed.formulas.manage')));

create view public.feed_formula_history with (security_invoker = true) as
select v.id, f.name, v.version, v.basis_kg::text as basis_kg, v.composition
from public.feed_formula_versions v join public.feed_formulas f on f.id = v.formula_id;
revoke all on public.feed_formula_history from public, anon, authenticated;
grant select on public.feed_formula_history to authenticated;

create function farm_private.record_feed_formula_version(
  p_name text, p_basis_kg text, p_composition jsonb, p_submission_id uuid, p_request_id uuid
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  label text := btrim(p_name);
  basis numeric;
  ingredient_total numeric;
  ingredient_count integer;
  normalized jsonb;
  formula uuid;
  next_version integer;
  entry_id uuid;
  entry public.feed_formula_versions;
begin
  if actor is null or not public.has_permission('feed.formulas.manage') then
    raise exception using errcode = '42501', message = 'Feed formula management permission is required.';
  end if;
  if label is null or char_length(label) not between 1 and 120 or label ~ '^[[:space:]]|[[:space:]]$'
    or p_basis_kg is null or char_length(p_basis_kg) > 40 or p_basis_kg !~ '^[0-9]+([.][0-9]+)?$'
    or jsonb_typeof(p_composition) is distinct from 'array' or p_submission_id is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter a formula name, basis weight and ingredient composition.';
  end if;
  if jsonb_array_length(p_composition) = 0 or exists (
    select 1 from jsonb_array_elements(p_composition) as r(line)
    where jsonb_typeof(line -> 'ingredientId') is distinct from 'string'
      or jsonb_typeof(line -> 'quantityKg') is distinct from 'string'
      or char_length(line ->> 'quantityKg') > 40
      or (line ->> 'quantityKg') !~ '^[0-9]+([.][0-9]+)?$'
      or (line ->> 'quantityKg') !~ '[1-9]'
  ) then
    raise exception using errcode = '22023', message = 'Enter a positive weight for each ingredient.';
  end if;

  basis := p_basis_kg::numeric;
  select count(distinct i.id), sum(r."quantityKg"::numeric),
    jsonb_agg(jsonb_build_object('ingredientId', i.id, 'ingredientName', i.name,
      'quantityKg', trim_scale(r."quantityKg"::numeric)::text) order by i.id)
  into ingredient_count, ingredient_total, normalized
  from jsonb_to_recordset(p_composition) as r("ingredientId" uuid, "quantityKg" text)
  join public.feed_ingredients i on i.id = r."ingredientId";
  if ingredient_count <> jsonb_array_length(p_composition) or ingredient_total is distinct from basis then
    raise exception using errcode = '22023', message = 'Use distinct configured ingredients whose weights sum to the basis weight.';
  end if;

  insert into public.feed_formulas (name) values (label)
  on conflict (lower(name)) do nothing;
  select id into strict formula from public.feed_formulas where lower(name) = lower(label) for no key update;
  select coalesce(max(version), 0) + 1 into next_version from public.feed_formula_versions where formula_id = formula;

  insert into public.feed_formula_versions (formula_id, version, basis_kg, composition, created_by, submission_id)
  values (formula, next_version, trim_scale(basis), normalized, actor, p_submission_id)
  on conflict (created_by, submission_id) do nothing returning id into entry_id;
  if entry_id is null then
    select * into strict entry from public.feed_formula_versions where created_by = actor and submission_id = p_submission_id;
    if row(entry.formula_id, entry.basis_kg, entry.composition) is distinct from row(formula, basis, normalized) then
      raise exception using errcode = 'P0409', message = 'Submission already exists with a different formula composition.';
    end if;
    return entry.id;
  end if;

  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'feed.formula.version.recorded', 'feed_formula_version', entry_id::text, p_request_id,
    jsonb_build_object('formulaId', formula, 'formulaName', label, 'version', next_version,
      'basisKg', basis, 'composition', normalized));
  return entry_id;
exception when invalid_text_representation then
  raise exception using errcode = '22023', message = 'Select valid ingredients.';
end;
$$;

create function public.record_feed_formula_version(
  p_name text, p_basis_kg text, p_composition jsonb, p_submission_id uuid, p_request_id uuid
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_feed_formula_version(p_name, p_basis_kg, p_composition, p_submission_id, p_request_id);

revoke all on function farm_private.record_feed_formula_version(text, text, jsonb, uuid, uuid),
  public.record_feed_formula_version(text, text, jsonb, uuid, uuid)
from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.record_feed_formula_version(text, text, jsonb, uuid, uuid),
  public.record_feed_formula_version(text, text, jsonb, uuid, uuid) to authenticated;
