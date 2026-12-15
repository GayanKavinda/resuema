#!/usr/bin/env bash
# Nightly: keep-alive query, encrypted pg_dump and secrets bundle to R2, Healthchecks ping (arch 2.4).
# Uses the SESSION pooler string and a pg_dump at least as new as the server. Needs: psql pg_dump age rclone curl.
set -euo pipefail
: "${SUPABASE_DB_URL_SESSION_POOLER:?}" "${AGE_PUBLIC_KEY:?}" "${R2_BUCKET:?}"
ts=$(date -u +%Y%m%dT%H%M%SZ)
ping() { [ -n "${1:-}" ] && curl -fsS -m 10 --retry 3 "$1$2" >/dev/null || true; }
trap 'ping "${HEALTHCHECK_DUMP_URL:-}" /fail' ERR

psql "$SUPABASE_DB_URL_SESSION_POOLER" -qAtc "select count(*) from plans" >/dev/null   # real query, prevents pausing
pg_dump "$SUPABASE_DB_URL_SESSION_POOLER" --no-owner --format=custom \
  | age -r "$AGE_PUBLIC_KEY" \
  | rclone rcat "r2:$R2_BUCKET/dumps/db-$ts.dump.age"
rclone lsf "r2:$R2_BUCKET/dumps/" | sort | head -n -30 | while read -r f; do rclone deletefile "r2:$R2_BUCKET/dumps/$f"; done
ping "${HEALTHCHECK_DUMP_URL:-}" ""

tar -czf - .env infra/secrets 2>/dev/null | age -r "$AGE_PUBLIC_KEY" | rclone rcat "r2:$R2_BUCKET/secrets/bundle-$ts.tar.gz.age"
rclone lsf "r2:$R2_BUCKET/secrets/" | sort | head -n -14 | while read -r f; do rclone deletefile "r2:$R2_BUCKET/secrets/$f"; done
ping "${HEALTHCHECK_SECRETS_URL:-}" ""
