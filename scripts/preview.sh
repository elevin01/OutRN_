#!/usr/bin/env bash
# Long-lived local API and refresh workers for Expo. No host Postgres or database reset.
set -euo pipefail
cd "$(dirname "$0")/.."
preview_compose() {
  docker compose -p outrn-preview -f compose.yaml -f compose.preview.yaml --profile refresh "$@"
}
preview_sql() {
  preview_compose exec -T db psql -X -U outrn -d outrn -v ON_ERROR_STOP=1 -qAtc "$1"
}

case "${1:-}" in
  up)
    preview_compose build app api refresh catalog
    preview_compose up -d --wait db
    preview_compose run -T --rm --no-deps app migrate
    # Only this local project's database has the marker. Never replay old snapshots over live data.
    seeded="$(preview_sql "select to_regclass('outrn_preview.seeded') is not null")"
    if [ "$seeded" = f ]; then
      preview_compose run -T --rm --no-deps --entrypoint bash app scripts/preview-seed.sh
      preview_sql 'create schema if not exists outrn_preview; create table outrn_preview.seeded as select now() as loaded_at'
    elif [ "$seeded" = t ]; then
      echo "Resuming the existing preview without reloading captures."
      # Apply guide corrections shipped since the previous launch. Its dates are fixed by the source.
      preview_compose run -T --rm --no-deps --entrypoint bash app scripts/preview-seed.sh guide
    else
      echo "Could not check the preview database." >&2
      exit 1
    fi
    preview_compose up -d --wait api
    preview_compose up -d refresh catalog
    echo "Preview API on port 4000. Run pnpm preview:status for job times, disabled sources and venue coverage."
    echo "Catalog imports require OUTRN_USER_AGENT in .env and automated OSM also requires a dedicated OVERPASS_URL."
    ;;
  status)
    preview_compose ps
    preview_compose exec -T refresh node packages/cli/dist/main.js refresh --status
    preview_compose exec -T catalog node packages/cli/dist/main.js refresh --catalog --status
    ;;
  stop)
    preview_compose stop refresh catalog api db
    ;;
  *)
    echo "Use pnpm preview:up, pnpm preview:status or pnpm preview:stop." >&2
    exit 2
    ;;
esac
