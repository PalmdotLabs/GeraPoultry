#!/usr/bin/env bash
# Run after applying migrations to a disposable local database:
#   bash supabase/tests/031_medicine_purchase_cost_correction_concurrency.sh
# Optional: SUPABASE_DB_URL overrides the local postgres connection.
set -euo pipefail

DB_URL="${SUPABASE_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
TMP_DIR="$(mktemp -d)"
ADMIN_A="85000000-0000-4000-8000-000000000001"
ADMIN_B="85000000-0000-4000-8000-000000000002"
SUPPLIER="86000000-0000-4000-8000-000000000001"
MEDICINE="86000000-0000-4000-8000-000000000002"
PURCHASE="86000000-0000-4000-8000-000000000003"
ORIGINAL_SUBMISSION="87000000-0000-4000-8000-000000000001"
SUBMISSION_A="87000000-0000-4000-8000-000000000002"
SUBMISSION_B="87000000-0000-4000-8000-000000000003"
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
where actor_id in ('$ADMIN_A', '$ADMIN_B') or target_id = '$PURCHASE';
delete from public.medicine_purchases where id = '$PURCHASE';
delete from public.medicines where id = '$MEDICINE';
delete from public.suppliers where id = '$SUPPLIER';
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
   'authenticated', 'authenticated', 'medicine-race-admin-a@example.test',
   'not-a-real-password', now(), now(), now(),
   '{"display_name":"Medicine Race Admin A"}'::jsonb),
  ('$ADMIN_B', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'medicine-race-admin-b@example.test',
   'not-a-real-password', now(), now(), now(),
   '{"display_name":"Medicine Race Admin B"}'::jsonb);
insert into public.user_roles (user_id, role_id)
select id, (select id from public.roles where code = 'admin' and is_system)
from auth.users where id in ('$ADMIN_A', '$ADMIN_B');
insert into public.suppliers (id, name) values ('$SUPPLIER', 'Medicine correction race supplier');
insert into public.medicines (id, name) values ('$MEDICINE', 'Medicine correction race item');
insert into public.medicine_purchases (
  id, medicine_id, supplier_id, purchased_on, quantity, purchase_cost, created_by, submission_id
) values (
  '$PURCHASE', '$MEDICINE', '$SUPPLIER', '2026-12-10', 1, 12.50, '$ADMIN_A', '$ORIGINAL_SUBMISSION'
);
SQL

mkfifo "$FIFO_A" "$FIFO_B"
exec 3<>"$FIFO_A"
exec 4<>"$FIFO_B"

psql "$DB_URL" -q -v ON_ERROR_STOP=1 <&3 >"$OUT_A" 2>&1 &
PID_A=$!
printf 'begin;\nset local role authenticated;\nselect set_config('\''request.jwt.claims'\'', '\''{"sub":"%s"}'\'', true);\nselect public.correct_medicine_purchase_cost('\''%s'\'', 0, '\''14.00'\'', '\''Concurrent correction A'\'', '\''%s'\'', gen_random_uuid());\nselect '\''medicine_correction_a_locked'\'' as ready;\n' \
  "$ADMIN_A" "$PURCHASE" "$SUBMISSION_A" >&3
wait_for_marker "$PID_A" "$OUT_A" medicine_correction_a_locked

psql "$DB_URL" -q -v ON_ERROR_STOP=1 >"$OUT_B" 2>&1 <<SQL &
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"$ADMIN_B"}', true);
select 'medicine_correction_b_started' as ready;
select public.correct_medicine_purchase_cost(
  '$PURCHASE', 0, '15.00', 'Concurrent correction B', '$SUBMISSION_B', gen_random_uuid()
);
commit;
SQL
PID_B=$!
wait_for_marker "$PID_B" "$OUT_B" medicine_correction_b_started

BLOCKED=""
for _ in $(seq 1 200); do
  BLOCKED="$(psql "$DB_URL" -tA -v ON_ERROR_STOP=1 -c "
    select exists (
      select 1 from pg_stat_activity
      where pid <> pg_backend_pid()
        and state = 'active'
        and wait_event_type = 'Lock'
        and query like '%$PURCHASE%'
    );
  ")"
  if [[ "$BLOCKED" == "t" ]]; then break; fi
  if ! kill -0 "$PID_B" 2>/dev/null; then cat "$OUT_B"; exit 1; fi
  sleep 0.1
done
if [[ "$BLOCKED" != "t" ]]; then
  echo "Second purchase correction did not wait for the row lock." >&2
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
  echo "Expected the stale purchase correction to fail." >&2
  cat "$OUT_B"
  exit 1
else
  PID_B=""
fi
grep -q 'This entry changed. Reload before correcting it.' "$OUT_B"

RESULT="$(psql "$DB_URL" -tA -v ON_ERROR_STOP=1 -c "
  select (
    select (corrected_purchase_cost = 14.00 and correction_version = 1)::text
    from public.medicine_purchases where id = '$PURCHASE'
  ) || '|' || (
    select count(*) from public.audit_events
    where target_id = '$PURCHASE' and action = 'medicine.purchase.cost.corrected'
  );
")"
if [[ "$RESULT" != "true|1" ]]; then
  echo "Medicine purchase correction concurrency invariant failed: $RESULT" >&2
  exit 1
fi
printf 'PASS: one purchase correction wins, the stale correction fails, and one audit event remains.\n'
exec 3>&-
exec 4>&-
