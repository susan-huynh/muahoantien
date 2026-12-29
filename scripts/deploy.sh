#!/usr/bin/env bash
set -Eeuo pipefail
source "$(dirname "$0")/vps-common.sh"
export APP_IMAGE=${1:?Pass GHCR image by digest}
[[ $APP_IMAGE =~ ^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$ ]] || exit 2
dc config --format json | python3 -c '
import json, re, sys
env = json.load(sys.stdin)["services"]["app"]["environment"]
if not re.fullmatch("[A-Za-z0-9+/]{43}=", env["WALLET_BANK_KEY"]):
    sys.exit("Invalid WALLET_BANK_KEY format. Check the original key.")
interval = env["ORDER_SYNC_INTERVAL_SECONDS"]
if interval != "0" and not (interval.isdecimal() and 120 <= int(interval) <= 86400):
    sys.exit("Invalid ORDER_SYNC_INTERVAL_SECONDS. Refusing automatic sync fallback.")
if env["NEXTAUTH_URL"] != "https://vivui.susanhuynh.cv":
    sys.exit("Unexpected production NEXTAUTH_URL.")
for provider in ("GOOGLE", "FACEBOOK"):
    if bool(env[provider+"_CLIENT_ID"]) != bool(env[provider+"_CLIENT_SECRET"]):
        sys.exit("Incomplete OAuth configuration: "+provider)
'
docker pull "$APP_IMAGE"
check_target
check_db "$(active_db)"
source scripts/release.sh
release_app
