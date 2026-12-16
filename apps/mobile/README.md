# OutRN mobile

The Expo app lives here; the recommendation engine stays in `packages/engine`. Mobile imports only
`@outrn/contracts` and talks to the v1 API over HTTP. It can run against the existing mock API with
no database. No contract or backend changes are required.

## Run

Use Node 22.13+ and the repository's pinned pnpm 10.28.0 (`corepack pnpm`).

```bash
corepack pnpm install
cp apps/mobile/.env.example apps/mobile/.env
# In apps/mobile/.env, set EXPO_PUBLIC_DEMO_MODE=true for the mock below.
corepack pnpm api:mock                 # terminal 1
corepack pnpm mobile:dev               # terminal 2, Expo dev server
# Or: corepack pnpm mobile:web
```

For a physical phone, set `EXPO_PUBLIC_API_URL=http://YOUR_COMPUTER_LAN_IP:4000` and run the API
with `HOST=0.0.0.0 corepack pnpm api:mock`. Both devices must be on the same network. Android
emulator hosts usually use `http://10.0.2.2:4000`; iOS Simulator can use localhost. Restart Expo
after changing environment variables. When running the real API beyond localhost, set `OUTRN_OPS_TOKEN`; it is a server-only secret and must never use an `EXPO_PUBLIC_` name. Native builds require the SDK 58 development environment (Node.js 22.13+);
this repo does not contain signing credentials or an EAS project registration. During the SDK 58 transition, Expo Go from the app stores may still only support SDK 57; use an SDK 58-compatible Expo Go build or a development build for phone testing. Verify the installed Expo Go SDK before scanning the QR code.

The explicit demo switch adds a persistent invented-data banner and permits the fixture's pinned
plan times for review. It does not change responses, rank results, or fabricate venues. The mock
ignores filter semantics and echoes selections; use a real API to validate actual recommendation
changes. For the real API, use its address and set `EXPO_PUBLIC_DEMO_MODE=false`. Public Expo
environment variables are bundled into the app; never put secrets in them. Release builds require an explicit HTTPS API endpoint (explicit loopback previews are allowed) and
production APIs must allow the web preview's origin if web access is required.

Approved design, review fixes and current screenshots: [APPROVED.md](docs/APPROVED.md).
First-run setup, storage, API handoff and review screenshots: [ONBOARDING.md](docs/ONBOARDING.md).

## Included

- Warm paper, DM Sans, orange actions, category artwork, accessible 44+ point controls, safe areas,
  native stack navigation, and Now / Saved / You tabs.
- A two-step first run: photo interest choices (or “Surprise me”), then foreground location or a
  supported area. Choices and progress are saved locally; the first result uses the existing API.
  Interests can be changed from You → What you like.
- One activity per screen, a right-side Idea / Save / Maps / Next rail, swipes between photos, scrolling details, hidden filters, API-generated
  area choices, frozen cursor paging, pull to refresh,
  low-supply explanations, expired searches, connection errors, and loading states.
- Tap the bird to see a suggestion for this specific outing. Scout ranks short ideas on the device
  using interests, feedback, other saved places, company, and the activity's details and conditions.
  A new user gets suggestions based on the activity and search. Similar profiles can see the same
  idea. Another idea cycles through up to three matches. Saving keeps the revealed choice intact.
  No separate profile, suggestion history, or external text generation service is required.
- Go Now opens a map and place summary with the chosen idea and the API's planned times. The
  card directs the user to details for booking, admission checks or later departures. Directions
  open the recommendation's travel-mode link in Maps. The API supplies endpoints and timed plan
  steps, so street-by-street routing stays in Maps. Demo places have no directions handoff.
- The map uses visible raster tiles from [OpenStreetMap](https://www.openstreetmap.org/copyright).
  Opening or expanding the map requests the displayed area's tile indices from
  `tile.openstreetmap.org`, which can reveal an approximate area and the device's IP address.
  Pins use the search origin and venue coordinates locally. No additional location permission
  is requested. The place summary and directions remain usable if the tiles fail.
- Details with every required caveat, age restriction, unknown price, per-fact evidence, and source
  attribution. Estimates remain estimates. Clock times use the response area's timezone.
- Compact Saved photo grid and device-local collections, with search, sort, a Fits now filter,
  collection editing, and removal with Undo. Existing identity-only saves are retained. Visible
  cards fetch current details; saving never persists eligibility or hours. Storage failures are visible.
- Session-only outing, directions handoff, manual arrival, and finish. A selected outing survives
  tab navigation but deliberately does not survive process restart. Foreground location is optional,
  with no background tracking. A fix is rounded to ~100 m on the device before it is sent; the API
  stores that origin with the search's snapshot (as it does the taste), and at ~1 km in its run records
  for 30 days. Exact coordinates never leave the device and are not saved on it. Photos load from
  Wikimedia and New York State's map server, which see the device's IP address and the places shown.
- Validated HTTP responses, request cancellation, a 15-second timeout, and safe external URL schemes.
- Your interests (contract 1.8 `taste`): photo choices during setup and detailed controls from You
  (tap once for a like, twice for not for you). Kept on the device and sent with each fresh search. The API
  stores sent weights with its paging snapshot. Results expire after 20 minutes; snapshots become
  eligible for deletion 24 hours after expiry and are removed by a later search. There is no
  scheduled cleanup or guaranteed deletion deadline. Going to an option nudges its interests up
  (+0.2), saving it a little (+0.1, undone by
  unsaving), and "Not for me" down (-0.15), through what the card says it is (contract 1.9
  `interests`), once per option and action in a session. "Not for me" also leaves that option out of
  fresh searches, previous pages and event suggestions for the rest of the session.
- Pull down on Now or tap “Find fresh options” in the card details to refresh. The app remembers
  the last 12 distinct cards viewed on Now for up to 20 minutes in memory. If the whole page was
  recently viewed, Now offers a shortcut to the next page or suggests changing the plan.
  Repeating the same search
  sends those item IDs as `seenIds` so the server can rank them lower. A different plan or a manual
  edit to interests clears this history. Cursor requests stay frozen and the parallel event search
  gets no seen IDs. The device never writes this list to disk. The API stores dismissals and interests
  with the paging snapshot. Its run records include the seen count, nearby results and per-item
  novelty scores, which can indicate which items were seen. Runs are eligible for cleanup after
  30 days.
- Happening soon (contract 1.10 `eventsOnly`): the parallel event search drops only category
  choices, keeping must-haves such as wheelchair access. Cuisine, diet and takeout requests skip
  the event search. It sends your interests and is stored like any search. An
  event starting within two hours (one you love first, not one already on the shortlist) shows as a
  pill under the category shortcuts; tapping it opens what's on, one event per screen, and the cross
  hides it for the session. A failure shows nothing.

Photos: a place's own freely licensed photos (contract 1.5 `photos`, from Wikimedia Commons) with
their credit linked to the source. Without any, representative photos of the kind of place, labelled
"Representative photo · not this place" with their credit ([sources](assets/photos/README.md)):
every kind but the catch-alls (activity, other) has one, and a restaurant or a cafe whose cuisine has one shows that food first
(a pizzeria, pizza). And an aerial photo of its spot (contract 1.13 `aerial`, New York State's orthoimagery, labelled
"Aerial view of this spot", loaded only from `orthos.its.ny.gov`): a park, a garden, a waterfront
and the like lead with the aerial, other places with the representative photo. When none of its own
loads, the same stand-ins. Cards on the Now list show the same picture, with a small "Aerial view"
or "Representative" badge and a one-line credit (a representative photo's starts "Representative
photo · not this place"); the category artwork shows there only when no
picture loads. Category
shortcuts across the top of the Now screen (All, Food, Coffee & sweets, Drinks, Outdoors, Art &
culture, Movies & shows, Games & play, Books) narrow the search in one tap.
Saved design and validation: [SAVED.md](docs/SAVED.md).
The bundled [onboarding photographs](assets/onboarding/README.md) illustrate interests and are
included in production. They are never used as photographs of a recommended venue.
DM Sans is bundled
under the SIL Open Font License; see `assets/fonts/OFL.txt`.

## Remaining product slices

Account sync, submission of venue corrections, persistent outings,
community feeds and live conditions need separate PRs.
There are no simulated successful sign-ins or report submissions. Filters are session-only.
Interests, area and travel mode persist. Manual entry starts from the area center; device entry
passes a foreground fix to the API. A returning device-location user is never prompted on launch:
the app checks existing permission and offers manual entry if it is unavailable.
Admission checks and booking happen with the venue; OutRN does not make a reservation.

## Validate

```bash
corepack pnpm mobile:typecheck
corepack pnpm --filter @outrn/mobile lint
corepack pnpm test
corepack pnpm check:boundaries
EXPO_PUBLIC_API_URL=https://YOUR_API_HOST EXPO_PUBLIC_DEMO_MODE=false corepack pnpm mobile:export
# Exports clear the Metro cache and check the build: the labelled representative photos ship, the demo text doesn't.
```

CI checks mobile lint, typecheck, and all-platform export. Native device QA, VoiceOver/TalkBack,
keyboard behavior, large system text, maps handoff, and signing remain required before release.
The Expo web preview is useful for UI review, but is not a replacement for native device testing.

All changes use a new branch and a pull request. Do not merge directly to `main`.
