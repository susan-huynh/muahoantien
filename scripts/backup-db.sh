#!/usr/bin/env bash
set -Eeuo pipefail
# Compose interpolates the inactive app too. Only this DB-only process needs these.
export NEXTAUTH_SECRET=unused-for-db-backup WALLET_BANK_KEY=unused-for-db-backup
source "$(dirname "$0")/vps-common.sh"
check_target
dir=${BACKUP_DIR:-$PWD/backups}
days=${RETENTION_DAYS:-7}
[[ $dir = /* && $days =~ ^[1-9][0-9]*$ ]]
mkdir -p "$dir"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
file="$dir/mht-$stamp.dump"
tmp=$(mktemp "$dir/.backup.XXXXXXXX")
trap 'rm -f -- "$tmp"' EXIT
db pg_dump -U postgres -Fc -Z 3 --no-owner --no-acl "$(active_db)" > "$tmp"
db pg_restore --list < "$tmp" >/dev/null
mv -n "$tmp" "$file"
[[ ! -e $tmp ]]
if [[ -n ${OFFSITE_REMOTE:-} ]]; then
  rclone copyto "$file" "${OFFSITE_REMOTE%/}/${file##*/}" --immutable --quiet
fi
# Only clean up a disposable database after createdb succeeds.
scratch="verify_${stamp,,}_$$"
db createdb -U postgres -O mht -T template0 "$scratch"
trap 'db dropdb -U postgres "$scratch"' EXIT
db pg_restore -U postgres --role=mht --no-owner --no-acl --single-transaction -d "$scratch" < "$file" 2>/dev/null || {
  echo "Backup restore verification failed" >&2
  exit 1
}
check_db "$scratch"
# Optional comparison against a frozen migration snapshot.
if [[ -n ${EXPECTED_TABLES_SHA256:-} ]]; then
  actual=$(sql -d "$scratch" < deploy/postgres/checksums.sql | sha256sum)
  [[ ${actual%% *} == "$EXPECTED_TABLES_SHA256" ]] || { echo "Restored table checksums differ" >&2; exit 1; }
  echo "Restored table checksums match snapshot"
fi
db dropdb -U postgres "$scratch"
trap - EXIT
find "$dir" -maxdepth 1 -type f -name 'mht-????????T??????Z.dump' -mtime "+$((days-1))" ! -name "${file##*/}" -delete
echo "Verified backup $stamp"
