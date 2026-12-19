#!/usr/bin/env bash
set -euo pipefail
export EXPO_PUBLIC_API_URL="${DEPLOY_PRIME_URL:-${URL:?Missing Netlify site URL}}"
export EXPO_PUBLIC_DEMO_MODE=false
export EXPO_NO_TELEMETRY=1
export TZ=UTC
pnpm install --frozen-lockfile
npm install --prefix deploy/beta --no-audit --no-fund
node deploy/beta/build.mjs
pnpm --filter @outrn/mobile export:web
printf 'User-agent: *\nDisallow: /\n' > apps/mobile/dist/robots.txt
