create function public.get_daily_egg_production(p_collection_date date)
returns table (
  shed_id uuid, shed_name text, grade_id uuid, grade_name text,
  good_egg_count text, cracked_egg_count text, dirty_egg_count text, total_egg_count text
)
language sql stable security invoker set search_path = ''
as $$
  select c.shed_id, s.name, c.grade_id, g.name, sum(c.good_egg_count)::text,
    sum(c.cracked_egg_count)::text, sum(c.dirty_egg_count)::text, sum(c.total_egg_count)::text
  from public.egg_collections c
  join public.sheds s on s.id = c.shed_id
  join public.egg_grades g on g.id = c.grade_id
  where c.collection_date = p_collection_date
  group by c.shed_id, s.name, c.grade_id, g.name
  order by s.name, g.name;
$$;
revoke all on function public.get_daily_egg_production(date) from public, anon, authenticated;
grant execute on function public.get_daily_egg_production(date) to authenticated;

create function public.get_daily_expense_totals(p_expense_date date)
returns table (category_id uuid, category_name text, total_amount text)
language sql stable security invoker set search_path = ''
as $$
  select e.category_id, c.name, sum(e.amount)::text
  from public.expenses e
  join public.expense_categories c on c.id = e.category_id
  where e.expense_date = p_expense_date
  group by e.category_id, c.name
  order by c.name;
$$;
revoke all on function public.get_daily_expense_totals(date) from public, anon, authenticated;
grant execute on function public.get_daily_expense_totals(date) to authenticated;
