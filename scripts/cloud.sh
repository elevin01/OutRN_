#!/usr/bin/env bash
# Single-host pilot. No provider, billing, DNS or local preview changes.
set -euo pipefail
cd "$(dirname "$0")/.."
cloud_compose() {
  docker compose --env-file .env.cloud -p outrn-cloud -f compose.cloud.yaml --profile tools "$@"
}
cloud_query() {
  cloud_compose exec -T db psql -X -U postgres -d outrn -v ON_ERROR_STOP=1 -qAtc "$1"
}
cloud_cli() {
  cloud_compose run -T --rm --no-deps app "$@"
}
cloud_health() {
  cloud_compose exec -T "$1" node packages/cli/dist/main.js refresh "${@:2}"
}

case "${1:-}" in
  init|up)
    cloud_compose config --quiet
    # Build sequentially to keep peak memory down on a small VM.
    cloud_compose build app
    cloud_compose build proxy
    cloud_compose up -d --wait db
    cloud_cli migrate
    ready="$(cloud_query "select to_regclass('outrn_cloud.initialized') is not null")"
    case "$1/$ready" in
      init/f)
        # One operator-initiated live import. Never replay development snapshots on the server.
        cloud_query 'create schema if not exists outrn_cloud; create table if not exists outrn_cloud.loaded (slug text primary key)'
        for area in yonkers bronxville white_plains les; do
          loaded="$(cloud_query "select exists (select from outrn_cloud.loaded where slug='$area')")"
          case "$loaded" in
            t) continue ;;
            f) ;;
            *) echo "Cannot verify area import state." >&2; exit 1 ;;
          esac
          cloud_compose run -T --rm --no-deps --entrypoint node app deploy/import.mjs "$area"
          cloud_cli ingest guide --area "$area"
          cloud_cli areas launch "$area" --state test
          cloud_query "insert into outrn_cloud.loaded values ('$area')"
        done
        cloud_query 'create table outrn_cloud.initialized as select now() as loaded_at'
        ;;
      up/t)
        # Apply reviewed changes without extending the dates in the guide.
        for area in yonkers bronxville white_plains les; do
          cloud_cli ingest guide --area "$area"
        done
        ;;
      init/t) echo "Already initialized. Use up." >&2; exit 1 ;;
      *) echo "Cloud initialization incomplete. Check the database before using init." >&2; exit 1 ;;
    esac
    cloud_compose up -d --wait api
    cloud_compose up -d refresh catalog
    # Recreate the proxy on upgrades so it reads the current Caddyfile.
    cloud_compose up -d --no-deps --force-recreate proxy
    ;;
  status|health)
    cloud_compose ps
    result=0
    cloud_health refresh "--$1" || result=1
    cloud_health catalog --catalog "--$1" || result=1
    if [ "$1" = health ]; then
      bash scripts/check-cloud-web.sh || result=1
    fi
    exit "$result"
    ;;
  backup)
    # Stream a custom-format dump to a secure off-host destination.
    if [ -t 1 ]; then echo "Redirect the backup to a private file." >&2; exit 2; fi
    cloud_compose exec -T db pg_dump -Fc -U postgres -d outrn
    ;;
  *)
    echo "Usage: bash scripts/cloud.sh {init|up|status|health|backup}" >&2
    exit 2
    ;;
esac
