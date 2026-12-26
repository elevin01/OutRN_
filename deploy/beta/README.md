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

Each deploy owns its own public snapshots. Use trusted manual releases and leave automatic fork builds disabled.

### Acceptance checks

Run pnpm test packages/api/test/phone-beta.test.ts. For a production export, set URL to the separate HTTPS beta origin and run bash deploy/beta/build.sh. Check /v1/areas, /v1/coverage, and a POST to /v1/recommendations with {"areaId":"yonkers","windowMinutes":180}. Check the exported icons and manifest, then in iPhone Safari use Share → Add to Home Screen → Open as Web App. Test without Wi-Fi, allowing or declining location, opening a venue link, swiping through a second page and relaunching with a saved place.
