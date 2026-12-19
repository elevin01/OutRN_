#!/usr/bin/env bash
# Exercise Safari's entry point, router fallback and cross-origin API permissions.
set -euo pipefail
app=https://app.getoutrn.com
api=https://api.getoutrn.com
cloud_get() {
  curl --fail --silent --show-error --max-time 15 "$@"
}
home="$(cloud_get "$app/")"
[[ "$home" == *'/manifest.webmanifest'* && "$home" == *'/_expo/static/js/web/'* ]]
[[ "$(cloud_get "$app/saved")" == "$home" ]]
manifest="$(cloud_get "$app/manifest.webmanifest")"
[[ "$manifest" == *'"standalone"'* ]]
cloud_get "$app/apple-touch-icon.png" >/dev/null
headers="$(cloud_get -D - -o /dev/null -H "Origin: $app" "$api/v1/areas")"
preflight="$(cloud_get -D - -o /dev/null -X OPTIONS -H "Origin: $app" \
  -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: content-type' \
  "$api/v1/recommendations")"
for response in "$headers" "$preflight"; do
  tr -d '\r' <<< "$response" | grep -Fix "access-control-allow-origin: $app" >/dev/null
done
grep -Ei '^access-control-allow-methods:.*POST' <<< "$preflight" >/dev/null
grep -Ei '^access-control-allow-headers:.*content-type' <<< "$preflight" >/dev/null
