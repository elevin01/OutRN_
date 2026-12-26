# OutRN

Feasibility-first local discovery. Someone opens it with a few hours free, sees three options that are
actually doable in that window, picks one, and leaves.

This repository holds the **supply pipeline and recommendation engine** (stages 0–3 of the build plan),
the **API** that serves them, and the **consumer web app** (stage 4). The UI and the backend meet only
at a versioned HTTP contract, `@outrn/contracts`, so they can be developed independently — see
[CONTRIBUTING.md](CONTRIBUTING.md).

```
sources ──▶ raw store ──▶ identity ──▶ facts (append-only) ──▶ current_facts ──▶ engine ──▶ 3 cards
 (OSM,        source_       venues,       evidence with        best value per      feasibility,
  first-      entities,     entity_       class · source ·     attribute, with     ranking,
  party,      ingestion_    links         age · lineage        confidence          diversity,
  NWS)        runs                                                                 reasons
```

## Principles the code enforces

- **Estimates never become facts.** Every fact carries an evidence class (`published`, `observation`,
  `estimate`). A category default can downgrade a card to *Check first*; it can never exclude on its own
  and is never rendered as a claim.
- **A fetch is not a verification.** `fetched_at`, `source_updated_at` and `observed_at` are separate
  columns. Copy like "hours checked today" can only come from an event that justifies it.
- **Agreement counts once per lineage.** Three directories repeating one upstream are one source.
- **Feasibility is a gate, not a score.** Arrival, admission cutoff, useful time and return deadline
  are computed; "open now" is never an input. Last entry limits *arrival*, not the end of the visit.
- **Nothing in the request path calls an external API.** The engine reads materialized tables only.
- **Every connector is gated by `source_policies`.** Unknown permission means disabled. A source with
  open conditions (Foursquare, Google, Ticketmaster) is registered but off.
- **Fewer than three is a real answer.** The engine names the specific relaxation; it never widens a
  budget, accessibility or travel constraint silently.

## How Now picks three

A broad search balances the time available, company, interests and variety. For the same plan,
send `seenIds` to prefer suitable unseen options within each standing. A new search can reuse
a Ready option when alternatives run out. A dismissal removes the option. The stored order stays
fixed while paging, and the paging snapshot omits the list of viewed IDs.

A favorite, an imminent ticketed event or a nearby game can earn a first-page spot marked
*Check first*. For the event and game promotion the venue must have a site to check and the only
uncertainty must be ticket admission or opening hours respectively. This leaves eligibility,
age checks and warnings intact. Travel estimates account for bridges across the lower Hudson
and Long Island Sound. They still use estimated speeds and distances.

## Quick start

Requirements: Node 22+, pnpm 10, PostgreSQL 16 with PostGIS (local), or a Supabase project.

```bash
pnpm install
cp .env.example .env            # set OUTRN_USER_AGENT to something that identifies you
pnpm db:start                   # throwaway local cluster on port 54329 with PostGIS
pnpm db:migrate                 # schema + policy seeds + two test areas (les, bronxville)

# Offline: run the whole slice on the synthetic fixture
pnpm outrn ingest osm --area les --from-file fixtures/osm/les-synthetic.json
pnpm outrn ingest photos --area les --from-file fixtures/wikimedia/les-synthetic.json
pnpm outrn recommend --area les --at 2026-10-03T22:30:00Z --minutes 180 --all
pnpm outrn backtest --area les

# Online (a machine that can reach overpass-api.de): ingest the real area and save the response
pnpm outrn ingest osm --area les --save fixtures/live/les.json
pnpm outrn ingest osm --area bronxville --save fixtures/live/bronxville.json
# (reaches www.wikidata.org and commons.wikimedia.org) the venues' own free photos, after ingest osm
pnpm outrn ingest photos --area les --save fixtures/live/les-photos.json
```

### Add the local guide to an existing database

Run these after the ordinary area imports. They use the configured database, keep existing
data and leave launch settings unchanged. The fresh local setup below also loads the guide.

```bash
pnpm db:migrate
pnpm outrn ingest guide --area white_plains
pnpm outrn ingest guide --area bronxville
pnpm outrn ingest guide --area les
pnpm outrn ingest guide --area yonkers
pnpm outrn ingest guide --area bronx
```

For a database that already has the earlier guide, rerun these imports once after upgrading.
This installs the group and age safeguards for venues also covered by another source.
The hourly refresh never renews a lapsed review deadline.

The guide combines published hours, prices and entry rules with original ideas for an outing.
Each entry links to the venue. Hours are local and availability still needs checking where
indicated. Schedule coverage starts December 15, 2026. The first weekly schedules end
December 20. Recheck each source before extending its dates in `packages/ingest/src`.
Replaying a capture cannot renew it. The dated listings in `seasonal.ts` stop on their
published dates. No external API key or network request is needed to replay them.

### Persistent Expo preview on a Mac

With Docker Desktop open, use `pnpm preview:up` from the repository root. Free port 4000
first if an older preview is running. This starts the API on your local network. Use a
trusted network. The app uses `EXPO_PUBLIC_API_URL=http://<Mac LAN IP>:4000` and
`EXPO_PUBLIC_DEMO_MODE=false` in `apps/mobile/.env`. Start Expo with `pnpm mobile:dev`.

The separate Compose project `outrn-preview` imports the bundled captures once. Yonkers
starts with partial coverage. Later starts keep the database and refresh history, migrate
the schema and apply local guide changes. The existing `pnpm real` workflow is unchanged.
This preview has its own volume and does not copy changes from another database.

Use `pnpm preview:status` to see container health, disabled feeds, last successes, next runs,
and area coverage. Allow time for the first refresh. Set a valid `OUTRN_USER_AGENT` with contact
information in the root `.env` for catalog reads. Scheduled OSM also requires a dedicated
`OVERPASS_URL`. Re-run `pnpm preview:up` after changing configuration. A catalog with no
enabled jobs reports unhealthy. Live provider views need the separate HTTPS setup below.

`pnpm preview:stop` stops the services and preserves the volume. The workers require an
awake Mac with Docker running. They pick up overdue jobs when the preview resumes.

### Try it on real places

```bash
pnpm real        # every capture in fixtures/live, ingested and served by the real API on :4000
OUTRN_API_URL=http://localhost:4000 pnpm web:dev          # the web app, on real places
# or the mobile app: EXPO_PUBLIC_API_URL=http://<this computer>:4000 and
# EXPO_PUBLIC_DEMO_MODE=false in apps/mobile/.env, `HOST=0.0.0.0 pnpm real`, then pnpm mobile:dev
```

`pnpm real` starts the local database if it isn't running, builds a fresh `outrn_real` database
from the OpenStreetMap captures in `fixtures/live` (the Lower East Side, Bronxville and White Plains),
checks their places against Overture Maps, adds the destinations around them, switches those areas
on, fetches their weather from the National Weather Service and their NYC Parks events from NYC Open
Data (both optional: without them, plans go without, and it says so), replays the library and town
calendars when `fixtures/live/calendars.json` holds a read, and starts the API.
The local preview also lets you test Yonkers with partial coverage from both neighboring
captures. This does not launch a service area on an existing API database.

**NYC Parks events** (`pnpm outrn ingest nyc-parks --area <slug>`): the next two weeks of public
events in the city's parks, refreshed daily by NYC Parks (about a thousand: classes, tours,
festivals, film nights, concerts, Halloween parades). An area keeps the ones within its reach, each at
a site of its own, as the listing says: its times, its page, its categories as interests ("Fall
Festivals" is festivals), register first or walk in, full when registration has closed, cancelled
when the title says so, free only when it says so without condition ("free for members" is not),
and made for children when it is "Best for Kids" (it leads for a family and sinks for grown-ups on
their own). An event the area's next read no longer lists is withdrawn once no area lists it. A
walk-in event can be joined late and left when it's time to go, so a festival afternoon fits a
two-hour window. Migration `0027` switches the source on, recording the founder's reading of NYC
Open Data's terms of use (29 October 2026); `enabled = false` in `source_policies` switches it off.

**Ticketed events** (`pnpm outrn ingest ticketmaster --area <slug>`, `... ingest seatgeek ...`): the
next two weeks of concerts, comedy, theatre and sports around an area from Ticketmaster's Discovery API
and SeatGeek's API. Each needs a free key in the environment (`TICKETMASTER_API_KEY`,
`SEATGEEK_CLIENT_ID`; in `.env`, which the CLI reads under whatever the shell already set), sent only to its own API and never saved, logged or put in
an error. An event is held at the venue we know by its name or address within 200 m of where the API
puts it, else at an event site of its own; the same show (by its title: every word of the shorter in
the longer, no part number added, never just a word in common) that the other API already lists at
that venue within 30 minutes is left out, unless it is adults only: then the other's copy, which may
say nothing of age, gives way to it. Kept: title, start, kinds from the API's classification ("Comedy" is comedy, not
theatre), the price range it gives, 21+ only when the API says adults only, the event's own page,
and SeatGeek's popularity score. No time yet ("TBA"), parking passes and VIP packages are left out. A
read of every page is the area's whole listing, so what the API stops listing is withdrawn. **Both
sources are registered switched off** until their terms are read for OutRN: migration `0028` has the
statement that switches each on and records the review.

**Films people are going to** (`pnpm outrn ingest films`): TMDB's films now playing in US cinemas and
trending this week, with its popularity. The twenty most popular are matched by title to the screenings
we list (at a cinema, or an event that says it is a film: a park's movie night), the screening's own
extras set aside ("Anora (35mm)", "Movie Night: Wicked", "The Brutalist + Q&A") but a film's subtitle
kept ("Mission: Impossible – The Final Reckoning" is not the series' last film). A match is a
`popularity` fact on the screening, lasting 36 hours unless refreshed, and so is SeatGeek's score on a
ticketed event. From 0.7 (a film among the ten most popular, a show in SeatGeek's top band) the engine
lifts the event and says so: "one of the most popular films right now", "popular right now". It needs
`TMDB_API_KEY` (a v3 key or v4 read token) and is **registered switched off** until TMDB's terms are
read (commercial use needs an agreement with TMDB): migration `0029`.

**Claude reading what no structured data describes** (`pnpm outrn ai events`, `... ai recheck`): most
cinemas', comedy clubs' and music rooms' own pages list their shows in words, not in JSON-LD (in the first
pass over 120 event venues' sites, 28 had none). For the event venues that list events
no other way, Claude reads their events page (the one the home page links: /events, /shows,
/now-playing, /showtimes…), fetched through the firstparty gate, and lists each event with a quote of
the page's own words. Nothing is believed that the page does not say: the quote must be on the page,
the title too, and the quote must carry the event's start time and its day (a date, a weekday, or
"tonight"), and nothing in it against them (a morning for an evening show, a date a week off); a
price only as the page writes it, sold out only in its words, and an age limit it states ("21+",
"18 and over") as the event's own (a limit only keeps a minor out; "all ages" never lifts one). An event that fails a check
is left out, the reason counted. A page is read at most once in 20 hours, cinemas first. `ai recheck`
re-reads the page of each event starting within 36 hours (each at most every 8) and marks it cancelled or
sold out when the page now says so for that one showing (a quote naming its title, day and start time,
and no other showing; "not cancelled" is not a cancellation): the engine leaves such an event out. A
later check that finds it listed again clears the mark. Spending is capped
over any 24 hours (`OUTRN_AI_DAILY_BUDGET_USD`, default $1.00), counted from each response's token usage
at its model's rates into the run log; a request that could pass the cap is not sent, nor its page
fetched. `outrn ai spend` shows the day so far. It needs `ANTHROPIC_API_KEY`; the model is
`OUTRN_AI_MODEL` (default `claude-opus-5-5`; `claude-haiku-5-5` costs a fraction per page), at low effort,
with Anthropic's server-side fallback when a request is declined. `outrn refresh` runs both every two
hours while the key is set.

**Library and town calendars** (`pnpm outrn ingest calendars [--area <slug>]`): the events in
libraries', towns' and nature centers' own calendars around the launch areas, for the next 30 days:
storytimes, LEGO clubs, author talks, concerts, nature walks and parades. The list in
`packages/ingest/src/calendars.ts` began with a survey of 104 calendars. It now includes combined
municipal feeds for Yonkers, Mount Vernon and Port Chester. Supported formats include
LibCal and other iCalendar feeds, WordPress's The Events Calendar (Westchester County Parks, nature
centers) and CivicPlus town calendars. Each host's robots.txt is asked first (a calendar that keeps
crawlers out, like LibraryMarket's, Google Calendar's files and NYPL's site, is not read), its requests
10 s apart or more. A library's events are at the library, or at the other place an event names if
we know it nearby; one that names a place of its own we don't know (a name, then its street or town:
"Bruce Museum, 1 Museum Drive") is left out, not put at the library. A town's are matched to a venue
by the place's name or address, or left out. Meetings, closings,
services, classes of service and online events are left out. Kept: title, times, the event's own
link, kinds from its categories, for children, registration and price only as stated. `pnpm capture`
saves a read (`fixtures/live/calendars.json`) and `pnpm real` replays it. On 18 October 2026: 21 of 21
feeds read, about 580 events in the next 30 days placed.

Each feed can withdraw its own missing events only after a complete read within the requested window.
A partial feed can add listings. A blocked town calendar leaves other towns' updates independent.
If every readable source fails, the loop retries in 30 minutes. A robots denial is respected.
Venue pages share each hourly batch between likely listings (including galleries, libraries, bookshops,
markets and clubs) and missing hours. Neither queue can take the whole batch while both have work.
A venue’s individual show or inferred calendar download cannot withdraw unrelated listings.

**Local guide upkeep**. Run `pnpm outrn ops guide` offline for source links and New York deadlines
for expired entries and entries ending within seven days. The hourly `guide` refresh job reports
these counts and rebuilds expired venue facts from still-current evidence. If a venue loses all
its evidence, it leaves search and place details. This job never extends hours, offers or tickets.
Review the linked publisher before changing a guide deadline or adding sessions. The guide itself
is offline. Eligible venue websites use the same registration, robots and rate limits as other
first-party sites. The optional paid reader has no new venue categories.

**Keeping it current** (`pnpm refresh`, or `pnpm outrn refresh`): one loop runs every live job on its
own cadence, the forecast hourly, NYC Parks' events twice a day, the library and town calendars daily,
and the venues' own websites (their hours, and what theatres, cinemas and music rooms list) hourly,
theirs first, each site on its own fetch interval. `pnpm real` starts it beside the API (its lines start
`[refresh]`; `REFRESH=0` leaves it off). A job runs only while its source is switched on in
`source_policies` and what it needs from the environment is set; one that can't run is said once and
skipped. A failure is tried again in 30 minutes and stops nothing else. A restart picks up from the
per-job checkpoint in Postgres. Overlapping workers claim each job once and renew a ten-minute lease while running. `--once` runs what is due and exits (for cron),
`--only nyc_parks,calendars` limits it, and `--list` shows the jobs.

**Checking the worker**. Apply migrations with `pnpm db:migrate` against the database the API uses.
Run `pnpm outrn refresh --status` for job times, missing keys, failures and area coverage.
`pnpm outrn refresh --health` exits nonzero for a missing, failed, abandoned or overdue job.
Disabled jobs appear separately. A successful run means the job finished, including any partial
results, and cannot guarantee coverage. Check the per-area counts and source run logs.
Automatic discovery includes venues with published hours but missing phone, price or menu
information. Successful automatic site reads are due again within a day. Refusals, host quotas
and robots rules still apply. The local guide expires on its stated dates.

For the Compose database, run `docker compose run --rm app migrate` after building the new image.
Once populated, start the independent worker with `docker compose up -d --build refresh`.
Use `docker compose exec refresh node packages/cli/dist/main.js refresh --status` to inspect it.
Alternatively run `pnpm outrn refresh --once` every five minutes from cron in the checkout
with the API database configured. An always-on host is needed for continuous updates.
The Compose database and the disposable local preview database are distinct.

### Refreshing the underlying catalog

The ordinary refresh loop can update a website without updating the underlying map entry.
Run the catalog worker alongside it on the same persistent database. It uses the existing
source policies and live importers. Configure a real contact in `OUTRN_USER_AGENT`.
For unattended OSM imports set `OVERPASS_URL` to a dedicated endpoint. The public
overpass-api.de default is disabled for scheduled reads. Without one, the remaining feeds
still run. Check disabled feeds in status, even on a healthy worker.

- After migration and initial loading, run `docker compose up -d --build refresh catalog`
  or schedule `pnpm outrn refresh --catalog --once` every five minutes alongside ordinary refresh.
- Use `pnpm outrn refresh --catalog --status` or `docker compose exec catalog node packages/cli/dist/main.js refresh --catalog --status`.
  Check both worker health checks. Restart the catalog worker after adding service areas.
- Each served area gets separate checkpoints for daily OSM, weekly Overture and Wikimedia
  photos, and destination imports every two weeks. To limit a run, use for example
  `pnpm outrn refresh --catalog --only photos:bronxville --once`. Large Overture reads
  can transfer hundreds of MB per area. A fresh preview would repeat these downloads.
- Scheduled OSM reads reject undated or empty snapshots and drops over 30% from at least
  20 previously held records. Investigate a rejected snapshot before manually importing it.
  HTTP success with an Overpass error remark also fails before any withdrawals.
- For a disposable Expo preview only, `CATALOG_REFRESH=1` opts into catalog reads on
  `pnpm real`. That command recreates the preview database and its checkpoints on each launch.

Recommendations are for right now, as they would be for someone there. The only database it
touches is `outrn_real` on the local cluster, dropped and recreated each run; it takes no database
URL. A capture named after something that isn't an area is skipped. A capture of a real area that
fails to replay stops it with an error before the API starts.

`pnpm capture` records the other areas (Yonkers, the Bronx, White Plains, Port Chester…), their
photos, their Overture places and their destinations into `fixtures/live`, on a machine that can reach overpass-api.de,
www.wikidata.org, commons.wikimedia.org and overturemaps-us-west-2.s3.us-west-2.amazonaws.com.
`pnpm capture yonkers white_plains` does just those, and reads the venues' own websites for their hours
(slow: minutes per area; `CAPTURE_SITES=0` skips it). Set `OUTRN_USER_AGENT` first. Each area is
recorded into a staging directory and replaces its `<area>.json`, `<area>-photos.json`,
`<area>-overture.json` and `<area>-destinations.json` only once every step for it has succeeded, so a failed capture keeps the
previous set as it was. It pauses 10 s between areas for Overpass (`CAPTURE_PAUSE_SECONDS`). Run
`pnpm real` again afterwards and the new areas are served too.

The ingest extent is derived, not configured: an area's `radius_m` is its origin catchment (where
people open the app from; the backtest samples origins there), and ingest covers that plus the
farthest a trip within the mode's max travel time can reach (walk ~1.5 km; drive ~13 km at night
with the Westchester evening parking rule). `--radius <m>` overrides it. `--save` records the extent
in the capture so a replay only tombstones records inside the area it actually covers.

Public Overpass mirrors are pools of servers that can lag one another by months (one answered in
October with June's data). A fetch whose data (`osm3s.timestamp_osm_base`) is more than 3 days old
is asked again, then refused with the mirror's name and the data's date: point `OVERPASS_URL` at
another mirror, or try later (`--max-data-age <days>` to accept older). In the database, an older
snapshot never wins over a newer one: an element's older version leaves the newer one standing, a
place a newer snapshot found missing (in any area, even while another still held it) is neither held
nor brought back unless it was edited after that, a snapshot older than the area's last withdraws
nothing (`ingest osm` says so), and a data time later than the snapshot could have been taken is
treated as unknown.

**Overture Maps** (free, no key) is a second opinion on the places OSM gives us. `outrn ingest
overture --area <slug>` reads the Overture places near the area's venues straight from Overture's
public bucket: the Lower East Side is about 40 MB and half a minute. A venue matches a place with the
same name within 120 m, or a partial name within 40 m of a fitting kind. A match marks it operating,
closes it only on Overture's own status signal for the same name and kind close by (and asks for a
check, and never over a founder's newer check), and adds a website or phone number no other source
has. Only records whose every source is CDLA-Permissive-2.0 or CC0-1.0 are kept: Foursquare's
(Apache-2.0) are left out until its NOTICE ships with the data. On the Lower East Side it matches
1,140 of 1,691 venues.

It also adds the places OSM lacks, as venues of their own, under strict rules:
- **The kind:** only kinds that change faster than mappers keep up (restaurants, cafés, bars,
  galleries, music venues, clubs, comedy clubs, arcades, farmers markets). Not fast food, and not
  parks, museums, libraries or other theatres, which OSM maps well.
- **The record:** open, confident (0.8+), updated in the last two years, and not from a company
  register alone.
- **The name:** a real name (not generic words, an address, a street, a company, a shop, or mostly
  another script), and not a chain's.
- **A way to check it:** a phone number, or a website of its own.
- **Not a duplicate:** nothing nearby may be it. No venue has its name within 500 m, none shares a
  distinctive word of it within 100 m, and none of its kind stands within 10 m. Identity
  resolution would not even flag one for review.

Such a venue has no hours, so it is always Check first. It loses its claims when a later read no
longer supports it, and a venue OSM later maps at the same spot joins it rather than duplicating
it. The Lower East Side capture adds 1,139 places (the Comedy Cellar and eight other comedy rooms
among them), leaving out 528 as possible duplicates, 125 chains and 212 stale records. Bronxville goes from 63 venues to 94. `--no-new-places` turns this off.

**Destinations** are the places worth going out of the way for: a preserve, gardens, a beach, a
lookout over the Hudson, an estate. `outrn ingest destinations --area <slug>` reads Overture's parks,
nature reserves, beaches, gardens, museums and historic sites around the area, out to the farthest a
long window may travel for one (a 60-minute drive from a drive area: about 50 km at night, six
half-degree reads, two and a half minutes from Bronxville). A place is a destination when:
- **It is on the curated list** (`CURATED_DESTINATIONS`, about 35 around southern Westchester and
  the Bronx): the places anyone local would name, each with a line on why. The record of that name
  nearest where the list puts it (within 4 km) is the place; its name, point and contact details
  are the record's.
- **Or its record says what it is:** a nature reserve or park whose name says preserve, sanctuary,
  reservation, nature center or arboretum, that Overture is sure of (0.9), with a website, and not
  across the Sound on Long Island. Beaches and state parks come only from the list: Overture files
  some far away under local points.

A destination a venue already has gets the destination fact on that venue; any other becomes a venue
of its own (walk-in and free only for the list's places: a record alone says nothing of who may go
in). Each area's claim is its own, so an overlapping area that does not name a place leaves another's
claim alone. In a search, a destination may be farther than the everyday limit when there is time: half
again from 2½ hours, double from 3½ (a 4-hour Saturday reaches a 60-minute drive), and the card says
it is worth the drive. One you walk (a preserve, a beach, a waterfront, a lookout) is usually open dawn
to dusk, as a park is; gardens, estates, the zoo and amusement parks stay Check first until their hours
are known.
Around Bronxville the read adds about 100. `--save` keeps only the few hundred records the selection
reads, so a capture replays the same destinations.

**Venues' own websites** fill in the hours no other source publishes (outside the city, four in five
places list none), and list what is on at theatres, cinemas, music rooms and arts centers. `outrn firstparty
discover --area <slug>` registers the website of each venue with no published hours, and of every
theatre, cinema, music room, arts center, museum, community center, bowling alley, arcade and activity venue regardless of its hours, when it is the
venue's own: never a social network, review site, map, booking or ordering service. `outrn firstparty
run --area <slug>` then reads them:
- **robots.txt first** (RFC 9309), read once a day per site: a page it disallows for our agent, or a
  site whose robots.txt can't be reached, is not read. Its crawl delay is kept.
- **Politely:** every request (each redirect hop and retry too, and robots.txt reads) passes one
  gate first: its host isn't backing off, its robots.txt allows that very path (compared as RFC 9309
  says, percent-encoding and all), and one of the host's four requests for the day is reserved for it.
  A host's requests are at least 5 s apart, eight sites at a time. A site that answers 429 or 503 is
  left alone for six hours or more; one that refuses (403), or that robots.txt keeps us from, is asked
  again in a month. Moving between its www. and bare name is followed; moving to another host is
  followed once, through that host's own gate.
- **What is read:** schema.org JSON-LD (hours, phone, price range, events); for hours, then
  microdata, then the hours the page writes out ("Mon – Thu: 11:30am – 9pm"), read strictly: nothing
  without am or pm, nothing under a happy hour, delivery or kitchen heading (until the next heading or
  the section's end) or caption, no season's or
  holiday's hours, no page giving two sets of hours for a day, and no weekday-only hours that say
  nothing of the weekend (an office's). On a government site, or one many venues share (a town's
  parks, a chain's stores), only structured data counts. When the page states no hours, its own
  "Hours", "Visit", "Location" or "Contact" page is read instead.
- **Its events:** where the home page shows the site lists them, through the same gate: The Events
  Calendar's REST API (a WordPress site running it), an iCalendar feed it links, or a page of its own
  for events (/events, /shows, /calendar …), read for its JSON-LD; and the page's own JSON-LD events.
  A theatre's events page comes before its hours page (a host's four requests a day go to what it is
  for). They are written as library calendars' are (`site-events.ts`, source `venue_events`): at the
  venue unless one names another place nearby; one that names a place of its own elsewhere (a touring
  date in Vienna, another branch) is left out, and a site found automatically never places one at
  another venue. Kinds from their schema.org types, an age limit only as stated (`typicalAgeRange`
  "21+"; "All ages" never lifts the venue's age rules), nothing for children about drink, a price only
  as stated (free only when the page says so, not for a price of 0), once when another source lists
  the same event there. A page lists some of a venue's events, so nothing is
  withdrawn for missing from one. A feed read to its end (every page of The Events Calendar's API, an
  iCalendar feed) is the site's listing: what it listed before and no longer lists by its last day
  read (a show taken down or moved) is withdrawn. On a host several venues share, only a feed under
  the venue's own path is read, and it never withdraws; a replay never withdraws either.
- **What is kept:** the facts, with the words or JSON they were read from as evidence (published,
  0.85 from structured data, 0.75 from the page's words), never the HTML. Hours a site no longer
  states stop counting. `--save` keeps what each site stated for `pnpm real` to replay; a run that
  could read no site saves nothing (and exits non-zero), and `--keep <earlier capture>` keeps its
  reads for sites this run couldn't read.
- **What it finds:** White Plains, October 2026: 237 sites registered, 103 read, opening hours from 61
  (a quarter of them); robots.txt kept us off 42, 15 refused us, and 29 events came with the pages.

**Weather** comes from the National Weather Service (free, no key). `outrn weather refresh` stores
each served area's hourly forecast; run it hourly (cron) on a machine that can reach api.weather.gov.
Requests only read it: rain likely or cold over the first two hours sinks parks and other outdoor
places, and a forecast over 12 hours old is ignored.

The same query brings in parking (`amenity=parking`, named or not). Parking never becomes a venue.
Ingest derives the places anyone may park into `parking_facilities`. It leaves out private,
customer-only and permit lots, deciding by the most specific access tag for a car. It also keeps
each venue's nearest three within about 400 m. A drive plan parks at the nearest one that is open
from parking until the car is collected.

## Areas

| Area | Default mode | State |
| --- | --- | --- |
| Lower East Side, Bronxville | walk, drive | test (served) |
| The Bronx | transit | ingest_only |
| Yonkers, Mount Vernon, New Rochelle, Scarsdale, White Plains, Mamaroneck & Larchmont, Rye, Port Chester, Tarrytown & Sleepy Hollow | drive | ingest_only |

An area's `launch_state` decides whether the API serves it: `test`, `private_beta` and `live` are
served; `ingest_only` areas are being filled and checked; `paused` ones are withdrawn. To bring one
online (needs network access to Overpass):

```bash
pnpm outrn areas list                                   # state, catchment, derived ingest extent, supply
pnpm outrn ingest osm --area white_plains --save fixtures/live/white_plains.json
pnpm outrn backtest --area white_plains                 # how often three options exist, by context
pnpm outrn recommend --area white_plains --all          # eyeball a run (works before launch)
pnpm outrn areas launch white_plains                    # the API and the UI dropdown now include it
```

`outrn areas add <slug> --name --lat --lon [--radius m] [--mode]` adds another town;
`outrn areas set` corrects a center or catchment. The new areas' centers were placed by hand on
each downtown's main street; check them on a map before launch. Drive areas' ingest extents are
~13–15 km and overlap, so venues are shared between neighbours.

## Container quick start

Docker Compose packages Node 22, the pinned pnpm dependency tree, the CLI, and PostgreSQL 16 with
PostGIS. No host Node, pnpm, or PostgreSQL installation is needed.

```bash
# Build the application image and start the database
docker compose build app
docker compose up -d db

# Initialize the schema and use the CLI
docker compose run --rm app migrate
docker compose run --rm app ingest osm --area les --from-file fixtures/osm/les-synthetic.json
docker compose run --rm app recommend --area les --at 2026-10-03T22:30:00Z --minutes 180 --all

# Run all tests (including the PostgreSQL/PostGIS integration test) and the full offline workflow
docker compose --profile test run --rm test
docker compose --profile test run --rm e2e

# Stop services. Add -v only when you also want to delete the local database volume.
docker compose down
```

Set `OUTRN_USER_AGENT` in the shell or a local `.env` before making live source requests. Compose
uses the named `outrn_postgres-data` volume so application data survives container replacement.

## API and web app

```
packages/web  ──HTTP──▶  packages/api  ──▶  engine · facts · db
                 ▲
        packages/contracts  (v1 schemas, types, fixtures)
```

`@outrn/api` (Hono, port 4000) validates requests, runs the engine, maps results to the v1 contract
and serves "More options" from a frozen snapshot of each search. The Next.js app (port 3000) has the
three-card view, place details, a Google Maps directions handoff, and an ops browser for the full
eligible-now decision set and persisted runs; it reaches the backend only through the API.

```bash
pnpm dev:mock          # UI work: mock API over the contract fixtures + web. No database.
pnpm dev               # real API (needs DATABASE_URL) + web
docker compose up --build web                  # database + API + web at http://localhost:3000
docker compose --profile mock up --build web-mock   # mock API + web, no database
```

Open `/ops/eligible` to evaluate candidates and inspect recent runs. Each consumer search links to
its persisted run. Ops pages are for operators: set `OUTRN_OPS_TOKEN` on the API and the web app,
and sign in with any username and the token as the password (HTTP Basic). The web app checks the
visitor's credential and forwards only that credential to the API, which checks it again; it never
attaches one on a visitor's behalf. Without a token, ops are off (web 404, API 401) unless
`NODE_ENV=development`, which `pnpm dev` sets; an unset `NODE_ENV` counts as production. Use a long
random token and serve both apps over HTTPS: Basic auth sends the password with every request.

`fixtures/osm/*-synthetic.json` are **invented** — see `fixtures/README.md`. They exist so the pipeline
runs identically offline; the identity-resolution traps in them (node+way duplicate, chain branches,
museum café, closed bar, six-year-old hours) are the acceptance cases.

## Commands

| Command | What it does |
| --- | --- |
| `outrn migrate [--reset] [--reapply <file>]` | Apply SQL migrations (reset drops everything; dev only). Refuses to run if an applied migration was edited since; `--reapply` re-runs one on a database that applied an earlier draft |
| `outrn ingest osm --area <slug> [--from-file p] [--save p] [--radius m]` | Overpass → raw store → identity → facts → materialize; extent = catchment + max reach |
| `outrn ingest photos --area <slug> [--from-file p] [--save p] [--radius m]` | Free photos the venues' OSM records name (a Commons file, or their Wikidata item's image), with credits; same extent |
| `outrn materialize [--area <slug>]` | Rebuild `current_facts`, publish states and verification tasks |
| `outrn recommend --area <slug> [--at iso] [--minutes n] [--back-by iso] [--budget n\|free] [--mood m] [--company c] [--categories a,b] [--wheelchair] [--offset n] [--all] [--json]` | Run the engine through the same request resolution as the API; `--offset` pages "More options"; `--all` prints every candidate with its class and exclusion reason; `--json` prints the exact v1 response the UI receives (`--cursor c` for more pages) |
| `outrn backtest --area <slug> [--grid n] [--hours ..] [--windows ..] [--budgets ..] [--days ..] [--out p]` | Coverage matrix: % of sample points × contexts with three options |
| `outrn ops queue` / `ops conflicts` / `ops health` | The two founder queues and the health strip |
| `outrn ops merge <from> <into> --reason` / `ops split <sourceEntityId> --reason` | Identity decisions, audited and reversible |
| `outrn ops override <venueId> boost\|exclude\|review --reason [--weight]` | Founder controls |
| `outrn firstparty add <venueId> <url> --reason` / `firstparty run [--force]` | Register a venue page; fetch JSON-LD → facts + occurrences |
| `outrn venues find <text> [--area]` | Venue ids by name, with current hours and their source |
| `outrn facts set <venue> <attribute> <value> --evidence "called 9/26" [--verified date] [--json]` | Record a fact you checked (published, source `founder`, trust 0.85); `<venue>` is an id or a unique name |
| `outrn facts show <venue>` | What the engine believes about a venue: value, evidence class, source, confidence, age |
| `outrn venues add --name --category --lat --lon --evidence [--hours --website --phone --area]` | Add a place OSM lacks; links to the existing venue instead if OSM has it |
| `outrn areas list` / `add` / `set` / `launch` / `pause` | Service areas and their lifecycle (see Areas) |

## Layout

```
packages/core       controlled vocabulary, evidence classes, geo + time helpers, name keys
packages/db         pg client, migration runner, migrations/, policy loaders
packages/sources    guarded fetch (rate limit, size cap, no private hosts, no cross-host redirects),
                    Overpass connector, raw store, NWS forecast, first-party JSON-LD extractor
packages/ingest     OSM tags → category + facts; the area pipeline; first-party job
packages/identity   pairwise scoring (strong/supporting/negative evidence), resolver, merge/split
packages/facts      append-only fact writer, opening-hours evaluation, current_facts materialization
packages/engine     feasibility, four scores, diversity, reason codes → card copy, DB loader, run persistence
packages/contracts  the v1 API contract: zod schemas, types, error codes, fixtures, schema/v1.json
packages/api        HTTP boundary: validation, request resolution, result mapping, paging snapshots, ops, mock
packages/web        the Next.js UI; depends on @outrn/contracts only
packages/cli        the commands above
fixtures/           synthetic Overpass responses + generator
```

## Tests

```bash
pnpm test           # engine correctness suite, identity traps, normalization, hours, JSON-LD, the contract
                    # (every fixture against the schemas), the mock API, and DB integration tests
                    # (pipeline idempotence, loader, founder facts, the v1 API end to end)
pnpm typecheck
pnpm check:boundaries   # the UI imports only @outrn/contracts
bash scripts/smoke.sh mock   # built web app against the mock API (`real` for the real API)
```

The engine suite (`packages/engine/src/feasibility.test.ts`) is the correctness list from the plan:
open-now-but-closed-before-arrival, last entry earlier than closing, overnight intervals, DST
boundaries, cancelled occurrence, late entry unknown, strict budget with unknown price, required
accessibility with unknown data, back-by deadlines, diversity, fewer than three.

## Deploying the database to Supabase

Migrations are plain SQL and run unchanged. Set `DATABASE_URL` to the project's direct (not pooled)
connection string and run `pnpm db:migrate`. Migration `0005_rls.sql` enables RLS and creates
anonymous read policies for eligible venues, occurrences and current facts when the `anon` and
`authenticated` roles exist. Workers and the API use the service role.

Workers (ingest, materialize, firstparty run, expiry) are ordinary CLI invocations; schedule them from a
small Node process on Railway/Fly with pg-boss, or from pg_cron calling an HTTP endpoint. Never run
them inside a serverless request.

Run `ingest osm` for each served area at least daily. Dates in OSM tags take effect at local
midnight in the area's timezone. A closing date is enforced at request time from that moment, and
no visit is planned past it. The first ingest afterwards records the closed status and unpublishes
the venue. Opening dates and survey expiries lapse on their own and are re-normalized on the next
ingest, even when nothing upstream changed.

Run `ingest photos` after it, weekly is enough. It replaces the area's photos as a whole: a tag
removed upstream, or a file deleted or relicensed on Commons, takes its photo along. Only freely
licensed photos (public domain, CC0, CC BY, CC BY-SA) are kept, each with the credit its license
requires, and the app shows them from Wikimedia's image servers. A Wikidata or Commons answer that
is an error (a rate limit, say) fails the run and changes nothing.

Every place in New York also has an aerial photo of its spot (contract 1.13 `aerial`): New York
State's orthoimagery (NYS ITS Geospatial Services, flown 2022–2025, 6 or 12 inch pixels), drawn by
the state's server for a box centred on the place (`packages/api/src/service/aerial.ts`; source
`nys_orthoimagery`, migration 0027). Nothing is fetched or stored: the API sends the URL. The apps
show it labelled when a place has no photo of its own, so no card goes without a picture. Outside
New York (Greenwich, across the Hudson; the state's line is in `ny-outline.ts`, generated from the
Census Bureau's TIGERweb by `pnpm --filter @outrn/api ny-outline`) there is none.

## What is deliberately not here yet

Foursquare OS Places connector (needs the export token; registered as disabled), Google Places/Routes
adapters (off by default, budget cap first), the post-Go
prompt endpoints, contributor reliability updates. Each has a table or a stub where it will land.

## Licensing note

OpenStreetMap data is ODbL. Facts derived from it are stored with `source_id = 'osm'` and lineage
`osm`, so the OSM-derived layer can be separated or the combined database published under ODbL —
that decision is open in the plan and must be made before production.

## Mobile app (Expo)

`apps/mobile` implements the mobile discovery and outing flow against the same v1 HTTP contract.
See [mobile setup and scope](apps/mobile/README.md). Start with `pnpm api:mock` and
`pnpm mobile:dev`; use `pnpm mobile:web` for a browser preview. All changes require a new branch
and a pull request.

### Optional live venue listings

Set `OUTRN_MAP_CARDS_ORIGIN` to the public HTTPS origin that serves this API.
Configure either a domain-restricted Apple MapKit JS token (`OUTRN_APPLE_MAPKIT_JS_TOKEN`)
or a website-restricted Google Maps JavaScript API browser key with Places UI Kit enabled
(`OUTRN_GOOGLE_UI_KIT_BROWSER_KEY`), or both. Both values are public in the corresponding
HTML page. Never supply signing material or server keys. Review provider terms, disclosures,
billing and hard quotas before enabling either browser integration. Restart the API.
Blank credentials disable that provider. No mobile keys or refresh worker variables are needed.

Open a venue in Expo or the web app and select a listing under **Live venue listings**.
Only that provider receives the destination query and coordinates through its SDK, along with the
viewer's IP address; the app and web page say so beside the listings and on the You screen.
Compare the address for possible matches. The SDK displays available details with its own
attribution. Nothing from these views is copied into the database, used to rank venues,
or used to clear a warning. The regular source policy for Google Places ingestion stays off.
Verify a known venue, a chain with several branches, no match, and a denied key on device.
