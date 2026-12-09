#!/usr/bin/env bash
# Run after applying migrations to a disposable local database:
#   bash supabase/tests/029_expense_amount_correction_concurrency.sh
# Optional: SUPABASE_DB_URL overrides the local postgres connection.
set -euo pipefail

DB_URL="${SUPABASE_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
TMP_DIR="$(mktemp -d)"
ADMIN_A="82000000-0000-4000-8000-000000000001"
ADMIN_B="82000000-0000-4000-8000-000000000002"
CATEGORY="83000000-0000-4000-8000-000000000001"
EXPENSE="83000000-0000-4000-8000-000000000002"
ORIGINAL_SUBMISSION="84000000-0000-4000-8000-000000000001"
SUBMISSION_A="84000000-0000-4000-8000-000000000002"
SUBMISSION_B="84000000-0000-4000-8000-000000000003"
FIFO_A="$TMP_DIR/session-a"
FIFO_B="$TMP_DIR/session-b"
OUT_A="$TMP_DIR/session-a.log"
OUT_B="$TMP_DIR/session-b.log"
PID_A=""
PID_B=""

clean_fixtures() {
  psql "$DB_URL" -q -v ON_ERROR_STOP=1 >/dev/null <<SQL
begin;
alter table public.profiles disable trigger profiles_require_remaining_active_admin;
alter table public.profiles disable trigger profiles_require_remaining_active_admin_on_delete;
alter table public.user_roles disable trigger user_roles_require_remaining_active_admin;
alter table public.user_roles disable trigger user_roles_require_remaining_active_admin_on_delete;
delete from public.audit_events
where actor_id in ('$ADMIN_A', '$ADMIN_B') or target_id = '$EXPENSE';
delete from public.expenses where id = '$EXPENSE';
delete from public.expense_categories where id = '$CATEGORY';
delete from auth.users where id in ('$ADMIN_A', '$ADMIN_B');
alter table public.profiles enable trigger profiles_require_remaining_active_admin;
alter table public.profiles enable trigger profiles_require_remaining_active_admin_on_delete;
alter table public.user_roles enable trigger user_roles_require_remaining_active_admin;
alter table public.user_roles enable trigger user_roles_require_remaining_active_admin_on_delete;
commit;
SQL
}

cleanup() {
  for pid in "$PID_A" "$PID_B"; do
    if [[ -n "$pid" ]]; then
      kill "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
    fi
  done
  clean_fixtures >/dev/null 2>&1 || true
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

wait_for_marker() {
  local pid="$1"
  local file="$2"
  local marker="$3"
  for _ in $(seq 1 200); do
    if grep -q "$marker" "$file"; then return; fi
    if ! kill -0 "$pid" 2>/dev/null; then
      cat "$file"
      exit 1
    fi
    sleep 0.1
  done
  echo "Timed out waiting for $marker." >&2
  cat "$file"
  exit 1
}

clean_fixtures
psql "$DB_URL" -q -v ON_ERROR_STOP=1 <<SQL
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at, raw_user_meta_data
) values
  ('$ADMIN_A', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'expense-race-admin-a@example.test',
   'not-a-real-password', now(), now(), now(),
   '{"display_name":"Expense Race Admin A"}'::jsonb),
  ('$ADMIN_B', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'expense-race-admin-b@example.test',
   'not-a-real-password', now(), now(), now(),
   '{"display_name":"Expense Race Admin B"}'::jsonb);
insert into public.user_roles (user_id, role_id)
select id, (select id from public.roles where code = 'admin' and is_system)
from auth.users where id in ('$ADMIN_A', '$ADMIN_B');
insert into public.expense_categories (id, name)
values ('$CATEGORY', 'Expense correction race');
insert into public.expenses (
  id, category_id, amount, expense_date, payment_method, created_by, submission_id
) values (
  '$EXPENSE', '$CATEGORY', 0.10, '2026-12-10', 'Cash', '$ADMIN_A', '$ORIGINAL_SUBMISSION'
);
SQL

mkfifo "$FIFO_A" "$FIFO_B"
exec 3<>"$FIFO_A"
exec 4<>"$FIFO_B"

psql "$DB_URL" -q -v ON_ERROR_STOP=1 <&3 >"$OUT_A" 2>&1 &
PID_A=$!
printf 'begin;\nset local role authenticated;\nselect set_config('\''request.jwt.claims'\'', '\''{"sub":"%s"}'\'', true);\nselect public.correct_expense_amount('\''%s'\'', 0, '\''0.40'\'', '\''Concurrent correction A'\'', '\''%s'\'', gen_random_uuid());\nselect '\''expense_correction_a_locked'\'' as ready;\n' \
  "$ADMIN_A" "$EXPENSE" "$SUBMISSION_A" >&3
wait_for_marker "$PID_A" "$OUT_A" expense_correction_a_locked

psql "$DB_URL" -q -v ON_ERROR_STOP=1 >"$OUT_B" 2>&1 <<SQL &
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"$ADMIN_B"}', true);
select 'expense_correction_b_started' as ready;
select public.correct_expense_amount(
  '$EXPENSE', 0, '0.50', 'Concurrent correction B', '$SUBMISSION_B', gen_random_uuid()
);
commit;
SQL
PID_B=$!
wait_for_marker "$PID_B" "$OUT_B" expense_correction_b_started

BLOCKED=""
for _ in $(seq 1 200); do
  BLOCKED="$(psql "$DB_URL" -tA -v ON_ERROR_STOP=1 -c "
    select exists (
      select 1 from pg_stat_activity
      where pid <> pg_backend_pid()
        and state = 'active'
        and wait_event_type = 'Lock'
        and query like '%$EXPENSE%'
    );
  ")"
  if [[ "$BLOCKED" == "t" ]]; then break; fi
  if ! kill -0 "$PID_B" 2>/dev/null; then cat "$OUT_B"; exit 1; fi
  sleep 0.1
done
if [[ "$BLOCKED" != "t" ]]; then
  echo "Second correction did not wait for the expense row lock." >&2
  cat "$OUT_B"
  exit 1
fi

printf 'commit;\n\\q\n' >&3
if wait "$PID_A"; then
  PID_A=""
else
  cat "$OUT_A"
  exit 1
fi
if wait "$PID_B"; then
  PID_B=""
  echo "Expected the stale correction to fail." >&2
  cat "$OUT_B"
  exit 1
else
  PID_B=""
fi
grep -q 'This entry changed. Reload before correcting it.' "$OUT_B"

RESULT="$(psql "$DB_URL" -tA -v ON_ERROR_STOP=1 -c "
  select (
    select (corrected_amount = 0.40 and correction_version = 1)::text
    from public.expenses where id = '$EXPENSE'
  ) || '|' || (
    select count(*) from public.audit_events
    where target_id = '$EXPENSE' and action = 'expense.amount.corrected'
  );
")"
if [[ "$RESULT" != "true|1" ]]; then
  echo "Expense correction concurrency invariant failed: $RESULT" >&2
  exit 1
fi
printf 'PASS: one expense correction wins, the stale correction fails, and one audit event remains.\n'
exec 3>&-
exec 4>&-
