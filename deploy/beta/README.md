# OutRN phone beta

This target serves the existing Expo web app and a same-origin subset of the v1 API. It needs neither a laptop nor PostGIS at runtime. Use a separate Netlify project built from this repository root, with settings in netlify.toml. Never attach the marketing domain. Use only a free workspace with auto-recharge disabled. Search engines get noindex and robots exclusions. The URL is public to anyone with the link.

### What the app uses

The recommendation engine and v1 schemas are shared with the database service. Only sourced guide entries and event calendars enter this pilot. Only a Netlify production build attempts initial reads. Previews and CI use the dated guide. A scheduled function attempts updates every four hours and retains only public event records. A failed source ages out at 12 hours. Venue hours have independent review deadlines. Check /v1/coverage for actual read times, active venues and dated events. Confirm feed support with live data before relying on a calendar. A successful empty calendar replaces older listings. No event booking or ticket quantity is inferred.

The Bronx (Fordham–Belmont) defaults to transit. Yonkers, Bronxville, Mount Vernon, New Rochelle and Scarsdale default to driving. A manual choice starts at the center. With location enabled the phone picks the closest center and plans from the rounded device location. Listings are shared across town lines and limited by travel time. These beta areas are independent of database launch states.

The function receives rounded location and taste weights for each search. Search state travels in POST bodies. No user records, search history or saved places go to blob storage. Detail pages give source schedules and links. No full OSM catalog, external map enrichment, live weather, aerial photography, or user reports in this deployment. Representative imagery stays labeled. For the full database service see ../README.md.

### Beta source controls

The beta uses the reviewed library and nature center feeds from CALENDAR_FEEDS and NYC Parks. See migrations 0025, 0027 and 0031. It has no access to a separate database's live switches. Apply any exclusion to the beta too. Set these environment variables for builds and functions, and redeploy.

- OUTRN_DISABLED_SOURCES accepts a comma-separated list of source IDs (calendars, nyc_parks, local_guide), individual calendar IDs, or * for all sources.
- OUTRN_EXCLUDED_VENUES accepts full venue names, separated by vertical bars or newlines. Include each event host alias as well.

Each deploy owns its own public snapshots. Leave automatic fork builds disabled.

### Releases from main

`.github/workflows/phone-beta-deploy.yml` publishes the existing `outrn-beta` project after the `CI` workflow succeeds for a push to `main`. It checks out the exact tested commit, skips it if main has advanced, and serializes publishes so an older run cannot finish after a newer release. PRs and failed CI runs never receive deployment credentials or publish.

One-time setup: create the GitHub environment `phone-beta` and add its `NETLIFY_AUTH_TOKEN` secret for an account authorized to deploy the existing project `332e68ca-eb90-4d0e-8539-01e47e70f4c7`. The workflow remains blocked until that credential exists. Keep direct Netlify Git auto-publishing disabled so it cannot bypass the CI gate. Do not put a token, build-hook URL, or temporary connector proxy URL in the repository. `.netlify/` is ignored because linking writes local project state there.

The release uses `netlify build --context production`, retrieving the project's production build settings, including source exclusions. `NETLIFY=true`, `CONTEXT=production`, and the beta URL enable production feed snapshots and refreshes. Keep source exclusions scoped to both Builds and Functions. The subsequent deploy reuses that build instead of rebuilding with different settings.

`/beta-version.json` records the tested commit and build time. After publishing, `live-check.ts` verifies that commit, the Expo scripts and CSP, and the existing API contracts. It allows empty recommendations during quiet hours. A failed build leaves the previous beta live; a post-publish smoke failure marks the release workflow failed and requires a forward fix. These automated checks do not replace the physical iPhone checks below.

### Acceptance checks

Run pnpm test packages/api/test/phone-beta.test.ts. For a production export, set URL to the separate HTTPS beta origin and run bash deploy/beta/build.sh. Check /v1/areas, /v1/coverage, and a POST to /v1/recommendations with {"areaId":"yonkers","windowMinutes":180}. Check the exported icons and manifest, then in iPhone Safari use Share → Add to Home Screen → Open as Web App. Test without Wi-Fi, allowing or declining location, opening a venue link, swiping through a second page and relaunching with a saved place.
