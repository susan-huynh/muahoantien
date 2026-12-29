#!/usr/bin/env bash
# Sourced by deploy.sh after acquiring the lock and checking the database.
start_app() {
  dc up -d --no-deps --pull never --wait --wait-timeout 100 app &&
    curl -fsS --max-time 10 http://127.0.0.1:3000/api/auth/providers >/dev/null &&
    curl -fsS --max-time 15 http://127.0.0.1:3000/dang-nhap >/dev/null
}

release_app() {
  local old previous
  old=$(dc ps -q app) || return 1
  if [[ -n $old ]]; then
    previous=$(docker inspect -f '{{.Config.Image}}' "$old") || return 1
    docker image inspect "$previous" >/dev/null || return 1
  fi
  if start_app; then
    printf '%s\n' "$APP_IMAGE" > .release.next && mv .release.next .release
    return
  fi
  echo "Deployment failed" >&2
  dc stop app || return 1
  if [[ -n $old ]]; then
    export APP_IMAGE=$previous
    if start_app; then
      echo "Previous image restored" >&2
    else
      echo "Rollback failed. Keep maintenance enabled." >&2
    fi
  fi
  return 1
}
