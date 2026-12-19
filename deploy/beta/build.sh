#!/usr/bin/env bash
set -euo pipefail
origin="${URL:?Missing Netlify site URL}"
if [[ "${CONTEXT:-production}" != production ]]; then origin="${DEPLOY_PRIME_URL:-$origin}"; fi
export EXPO_PUBLIC_API_URL="${origin/#http:/https:}"
export EXPO_PUBLIC_DEMO_MODE=false
export EXPO_NO_TELEMETRY=1
export TZ=UTC
pnpm install --frozen-lockfile
npm ci --prefix deploy/beta --no-audit --no-fund
node deploy/beta/build.mjs
pnpm --filter @outrn/mobile export:web
printf 'User-agent: *\nDisallow: /\n' > apps/mobile/dist/robots.txt
