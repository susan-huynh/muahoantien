#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname "$0")/vps-common.sh"
# Always create a new database. Failed imports remain isolated for inspection.
file=${1:?Supply a trusted custom dump}
target=${2:?Supply a NEW database name}
[[ -s $file && $target =~ ^[a-z][a-z0-9_]{0,47}$ ]]
db pg_restore --list < "$file" >/dev/null
db createdb -U postgres -T template0 -O mht "$target"
db pg_restore -U postgres --role=mht --no-owner --no-privileges --single-transaction -d "$target" < "$file" 2>/dev/null || {
  echo "Restore failed. Target left isolated." >&2
  exit 1
}
echo "Restored $target. Compare source first, then review schema before activation."
