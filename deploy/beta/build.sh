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
# Allow only Expo's script directory. A same-origin hosting overlay can
# otherwise intercept the bottom tabs even when its contents are invisible.
node --input-type=module > apps/mobile/dist/_headers <<'JS'
const origins = [process.env.EXPO_PUBLIC_API_URL, process.env.DEPLOY_URL].filter(Boolean);
const scripts = new Set(origins.map(value => {
  const url = new URL(value.replace(/^http:/, "https:"));
  if (url.protocol !== 'https:') throw new Error('Expected HTTPS for the phone beta');
  return url.origin + '/_expo/static/js/';
}));
console.log("/*");
console.log("  Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'; script-src " + [...scripts].join(' '));
JS
printf 'User-agent: *\nDisallow: /\n' > apps/mobile/dist/robots.txt
