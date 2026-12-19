#!/usr/bin/env bash
# Runs inside the preview app container. The caller records completion only after all imports succeed.
set -euo pipefail
if [ "${DATABASE_URL:-}" != 'postgres://outrn:outrn@db:5432/outrn' ] || [ "${OUTRN_PREVIEW_SEED:-}" != 'local-only' ]; then
  echo "Use pnpm preview:up for the isolated local demo." >&2
  exit 1
fi

preview_cli() {
  node packages/cli/dist/main.js "$@"
}
for area in bronxville les white_plains yonkers; do
  base="fixtures/live/$area"
  if [ "${1:-}" != guide ]; then
    if [ -s "$base.json" ]; then
      preview_cli ingest osm --area "$area" --from-file "$base.json"
      for kind in photos overture destinations; do
        if [ -s "$base-$kind.json" ]; then
          preview_cli ingest "$kind" --area "$area" --from-file "$base-$kind.json"
        fi
      done
      if [ -s "$base-sites.json" ]; then
        preview_cli firstparty run --from-file "$base-sites.json"
      fi
    elif [ "$area" != yonkers ]; then
      echo "Missing preview capture for $area" >&2
      exit 1
    else
      echo "Yonkers starts with partial coverage from neighboring captures and the local guide."
    fi
  fi
  preview_cli ingest guide --area "$area"
  if [ "${1:-}" != guide ]; then
    preview_cli areas launch "$area" --state test
  fi
done
if [ "${1:-}" != guide ] && [ -s fixtures/live/calendars.json ]; then
  preview_cli ingest calendars --from-file fixtures/live/calendars.json
fi
