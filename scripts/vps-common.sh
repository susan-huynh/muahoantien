#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")/.."
dc() { docker compose --env-file .env.production -f compose.production.yml "$@"; }
db() { dc exec -T db "$@"; }
sql() { db psql -X -qAt -v ON_ERROR_STOP=1 -U postgres "$@"; }
active_db() { db printenv APP_DB; }
check_target() {
  local target
  target=$(active_db)
  [[ $target =~ ^[a-z][a-z0-9_]{0,47}$ ]]
  # Pipe the resolved app credential directly to psql, never to argv or a log.
  dc config --format json | python3 -c '
import json, re, sys
services = json.load(sys.stdin)["services"]
db = services["db"]["environment"]
if db["APP_DB"] != sys.argv[1]:
    sys.exit("APP_DB mismatch. Reconcile DB configuration first.")
if not re.fullmatch("[0-9a-fA-F]{32,}", db["APP_DB_PASSWORD"]):
    sys.exit("Expected a hexadecimal application password.")
print(db["APP_DB_PASSWORD"])
' "$target" | db sh -ec 'read -r PGPASSWORD; export PGPASSWORD; psql -X -w -h 127.0.0.1 -U mht -d "$APP_DB" -c "SELECT 1" >/dev/null'
}
check_db() {
  sql -d "$1" -c 'SET ROLE mht;
    SELECT singleton FROM wallet_sync WHERE singleton;
    SELECT _id, code, "invitedBy", username, email, "passwordHash" FROM vivui_members LIMIT 0;
    SELECT order_id, amount, disputed FROM wallet_credits LIMIT 0;
    SELECT request_key, amount, status, approved_at FROM wallet_withdrawals LIMIT 0;
    SELECT id FROM wallet_accounts LIMIT 0;
    SELECT code FROM customer_codes LIMIT 0;
    SELECT sub_id FROM shopee_links LIMIT 0;' | grep -qx t
}
exec 9>.release.lock
flock -n 9 || { echo "Another maintenance task is running" >&2; exit 1; }
