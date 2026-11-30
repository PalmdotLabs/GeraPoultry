insert into public.permissions (code, name, description) values
  ('expenses.read', 'Read expenses', 'View expenses and category totals.'),
  ('expenses.create', 'Record expenses', 'Record authorized expenses.');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'admin' and r.is_system and p.code in ('expenses.read', 'expenses.create');

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120 and name !~ '^[[:space:]]|[[:space:]]$')
);
create unique index expense_categories_name_unique on public.expense_categories (lower(name));

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.expense_categories (id),
  amount numeric not null check (amount > 0 and amount < 'Infinity'::numeric),
  expense_date date not null check (expense_date between date '0001-01-01' and date '9999-12-31'),
  payment_method text not null check (char_length(payment_method) between 1 and 120 and payment_method !~ '^[[:space:]]|[[:space:]]$'),
  remarks text check (char_length(remarks) <= 500),
  created_by uuid not null references public.profiles (id),
  submission_id uuid not null,
  unique (created_by, submission_id)
);
create index expenses_date_idx on public.expenses (expense_date desc, id);
create index expenses_category_idx on public.expenses (category_id);

alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;
revoke all on public.expense_categories, public.expenses from public, anon, authenticated;
grant select on public.expense_categories to authenticated;
grant select (id, category_id, amount, expense_date, payment_method, remarks) on public.expenses to authenticated;
create policy expense_categories_read on public.expense_categories for select to authenticated
using ((select public.has_permission('expenses.read') or public.has_permission('expenses.create')));
create policy expenses_read on public.expenses for select to authenticated
using ((select public.has_permission('expenses.read')));

create view public.expense_history with (security_invoker = true) as
select e.id, e.expense_date, c.name as category, e.amount::text as amount, e.payment_method, e.remarks
from public.expenses e join public.expense_categories c on c.id = e.category_id;
revoke all on public.expense_history from public, anon, authenticated;
grant select on public.expense_history to authenticated;

create function farm_private.create_expense_category(p_name text, p_request_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  label text := btrim(p_name);
  entry_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p where p.id = auth.uid()
      and public.is_active_authoritative_admin(p.id, p.is_active)
  ) then
    raise exception using errcode = '42501', message = 'System administrator access is required.';
  end if;
  if label is null or char_length(label) not between 1 and 120 or label ~ '^[[:space:]]|[[:space:]]$'
    or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter an expense category.';
  end if;
  insert into public.expense_categories (name) values (label)
  on conflict (lower(name)) do nothing returning id into entry_id;
  if entry_id is null then
    return (select id from public.expense_categories where lower(name) = lower(label));
  end if;
  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (auth.uid(), 'expense.category.created', 'expense_category', entry_id::text, p_request_id, jsonb_build_object('name', label));
  return entry_id;
end;
$$;

create function farm_private.record_expense(
  p_category_id uuid, p_amount text, p_expense_date date, p_payment_method text,
  p_submission_id uuid, p_request_id uuid, p_remarks text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  method text := btrim(p_payment_method);
  notes text := nullif(btrim(p_remarks), '');
  expense_amount numeric;
  entry public.expenses;
  entry_id uuid;
begin
  if actor is null or not public.has_permission('expenses.create') then
    raise exception using errcode = '42501', message = 'Expense recording permission is required.';
  end if;
  if p_category_id is null or p_amount is null or char_length(p_amount) > 40 or p_amount !~ '^[0-9]+([.][0-9]+)?$'
    or p_expense_date is null or p_expense_date not between date '0001-01-01' and date '9999-12-31'
    or method is null or char_length(method) not between 1 and 120 or method ~ '^[[:space:]]|[[:space:]]$'
    or char_length(notes) > 500 or p_submission_id is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'Enter an expense category, amount, date and payment method.';
  end if;
  expense_amount := p_amount::numeric;
  if expense_amount <= 0 then
    raise exception using errcode = '22023', message = 'Enter an expense amount greater than zero.';
  end if;
  insert into public.expenses (category_id, amount, expense_date, payment_method, remarks, created_by, submission_id)
  values (p_category_id, expense_amount, p_expense_date, method, notes, actor, p_submission_id)
  on conflict (created_by, submission_id) do nothing returning id into entry_id;
  if entry_id is null then
    select * into strict entry from public.expenses
    where created_by = actor and submission_id = p_submission_id;
    if row(entry.category_id, entry.amount, entry.expense_date, entry.payment_method, entry.remarks)
      is distinct from row(p_category_id, expense_amount, p_expense_date, method, notes) then
      raise exception using errcode = 'P0409', message = 'Submission already exists with different expense details.';
    end if;
    return entry.id;
  end if;
  insert into public.audit_events (actor_id, action, target_type, target_id, request_id, metadata)
  values (actor, 'expense.recorded', 'expense', entry_id::text, p_request_id,
    jsonb_build_object('categoryId', p_category_id, 'amount', expense_amount,
      'expenseDate', p_expense_date, 'paymentMethod', method));
  return entry_id;
exception when foreign_key_violation then
  raise exception using errcode = 'P0404', message = 'Expense category not found.';
end;
$$;

create function public.create_expense_category(p_name text, p_request_id uuid)
returns uuid language sql security invoker set search_path = ''
return farm_private.create_expense_category(p_name, p_request_id);

create function public.record_expense(
  p_category_id uuid, p_amount text, p_expense_date date, p_payment_method text,
  p_submission_id uuid, p_request_id uuid, p_remarks text default null
)
returns uuid language sql security invoker set search_path = ''
return farm_private.record_expense(
  p_category_id, p_amount, p_expense_date, p_payment_method, p_submission_id, p_request_id, p_remarks);

revoke all on function farm_private.create_expense_category(text, uuid),
  public.create_expense_category(text, uuid),
  farm_private.record_expense(uuid, text, date, text, uuid, uuid, text),
  public.record_expense(uuid, text, date, text, uuid, uuid, text)
from public, anon, authenticated, service_role, supabase_auth_admin;
grant execute on function farm_private.create_expense_category(text, uuid),
  public.create_expense_category(text, uuid),
  farm_private.record_expense(uuid, text, date, text, uuid, uuid, text),
  public.record_expense(uuid, text, date, text, uuid, uuid, text) to authenticated;
