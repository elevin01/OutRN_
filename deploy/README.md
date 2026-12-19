# OutRN single-VM pilot

The stack serves the installable Expo web app at `https://app.getoutrn.com` and its API at `https://api.getoutrn.com`. The landing site stays on its existing host. The API, PostGIS, catalog and hourly refresh processes share one VM. A host outage affects all four. This setup does not provision resources or sign up for services.

## Before starting

- Verify trial or prepaid funds, expiration and a shutdown date. Keep Google in Free Trial mode. On DigitalOcean, plan to export data and destroy the VM before funds expire. Powering it off or setting a billing alert leaves it billable. Check for separately billed storage, IPs and backups.
- Use a clean checkout on a Linux x86-64 VM with Docker Engine, Compose v2, Bash, curl and OpenSSL. Restrict administrative access. Allow TCP 80 and 443 to Caddy. Keep database and application ports private. Point the `app` and `api` subdomains to this host. Check for stale AAAA records. Leave the apex and www records alone. Caddy obtains the certificate. The API is public, including areas in the test state.
- Create a new, private `.env.cloud` once in the repository root. Save it securely off the VM. The two passwords initialize an empty volume. Changing the file alone cannot rotate them. Run commands in a clean shell since exported variables override the file.

```bash
(
  set -euC
  umask 077
  admin=$(openssl rand -hex 32)
  app=$(openssl rand -hex 32)
  printf 'OUTRN_DB_ADMIN_PASSWORD=%s\nOUTRN_DB_PASSWORD=%s\nOUTRN_USER_AGENT="OutRN/0.1 (+https://getoutrn.com)"\n' "$admin" "$app" > .env.cloud
)
```

## First load and checks

Supply a dedicated Overpass interpreter in `OVERPASS_URL` for daily OSM updates. Without it, the first load requires fresh captures from a permitted data source. Generate them on a separate development database with the repository CLI below, then transfer the four JSON files into `fixtures/live/` on the VM. Ensure the container user can read them. Old repository snapshots lack the required freshness or extent. Daily OSM stays disabled until a dedicated endpoint is available.

```bash
set -e
mkdir -p fixtures/live
for area in yonkers bronxville white_plains les; do
  pnpm outrn ingest osm --area "$area" --save "fixtures/live/$area.json"
  sleep 10
done
```

On the VM run `bash scripts/cloud.sh init` from the repository root. Run one deployment at a time. An interrupted initial import can resume with the same command. Each area needs a dated, complete OSM read and eligible venues before launch. The remaining feeds run on their existing schedules. Allow time for the first cycle.

```bash
bash scripts/cloud.sh status
bash scripts/cloud.sh health
curl -fsS https://api.getoutrn.com/v1/areas
curl -fsS -H 'Content-Type: application/json' -d '{"areaId":"yonkers","windowMinutes":180}' https://api.getoutrn.com/v1/recommendations
```

Review both job lists, disabled sources, per-area coverage, sample venue details and the next successful run before switching the client. Health reports failures with a nonzero exit. Hook this command into a monitor for alerts. Container restarts alone cannot fix missing credentials or upstream failures. No additional cron invocation of the refresh jobs is needed.

## iPhone access

The proxy image includes the Expo web export built against the HTTPS API with demo mode off. It needs an internet connection and runs independently of Metro. Run `bash scripts/check-cloud-web.sh` after both DNS records resolve to verify the app shell, saved route, manifest, icon and browser API access.

On iPhone, open `https://app.getoutrn.com` in Safari. Tap Share, choose Add to Home Screen, enable Open as Web App if displayed, then tap Add. Start setup from that icon. Preferences and saves are local to the installation. Existing Expo Go saves do not transfer.

With the Mac off, check manual selection of Yonkers, location permission and denial, a real venue, saving and reopening, and the directions link. Verify location and reopening on the physical device before inviting testers. Browser and native features may differ. Keep the existing Expo development setup for native testing.

## Optional Google listing

Leave `OUTRN_GOOGLE_UI_KIT_BROWSER_KEY` unset until testing. For a billed project, enable Maps JavaScript API and Places UI Kit, restrict the browser key to those APIs and `https://api.getoutrn.com/*`, and set conservative quotas. The key is visible in the page. Never use a server key here. Check listing search and details from the device. The listing opens on demand and does not populate the database. Apple credentials are not passed through.

## Updates and backups

Stream a dump from `bash scripts/cloud.sh backup` over SSH into a private off-host file. Verify the command succeeded and rehearse a restore on an isolated PostGIS instance with the same roles using `pg_restore --exit-on-error`. Schedule and check off-host backups before relying on the pilot. No automated backup service is bundled.

After backup, update the checkout and run `bash scripts/cloud.sh up` to rebuild, migrate, reload reviewed guide changes and restart services. Confirm status and health again. Preserve the project name and volumes. Never run the disposable preview reset against this database.
