import type { PlaceDetails } from "@outrn/contracts";

type Provider = { id: "apple" | "google"; label: string; origin: string; browserToken: string };
export const MAP_PATH = "/v1/places/:id/maps/:provider";

/** Only public, domain-restricted browser credentials belong here. Never server keys. */
export function mapProviders(env: Readonly<Record<string, string | undefined>>): Provider[] {
  const origin = env["OUTRN_MAP_CARDS_ORIGIN"]?.trim().replace(/\/$/, "");
  if (!origin || !URL.canParse(origin) || !origin.startsWith("https://") || new URL(origin).origin !== origin) return [];
  const providers: Provider[] = [];
  const apple = env["OUTRN_APPLE_MAPKIT_JS_TOKEN"]?.trim();
  const google = env["OUTRN_GOOGLE_UI_KIT_BROWSER_KEY"]?.trim();
  if (apple && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(apple)) providers.push({ id: "apple", label: "Apple Maps", origin, browserToken: apple });
  if (google && /^[\w-]+$/.test(google)) providers.push({ id: "google", label: "Google Maps", origin, browserToken: google });
  return providers;
}

export function withLiveMaps(place: PlaceDetails, providers: Provider[]): PlaceDetails {
  if (!providers.length) return place;
  return { ...place, liveMaps: providers.map(({ id, label, origin }) => ({
    id, label, url: origin + MAP_PATH.replace(":id", encodeURIComponent(place.id)).replace(":provider", id),
  })) };
}

// Separate documents keep SDKs, attribution and results apart. Content never flows back into
// OutRN. The query describes the destination, never the visitor or their route.
export function liveMapPage(place: Pick<PlaceDetails, "name" | "address" | "location">, provider: Provider): string {
  const query = JSON.stringify([place.name, place.address].filter(Boolean).join(", ")).replace(/</g, "\\u003c");
  const { lat, lon } = place.location;
  const apple = provider.id === "apple";
  const script = apple
    ? `<script async crossorigin src="https://cdn.apple-mapkit.com/mk/6/mapkit.core.js" data-callback="start" data-libraries="services,full-map" data-token="${provider.browserToken}" onerror="fail()"></script>`
    : `<script async src="https://maps.googleapis.com/maps/api/js?key=${provider.browserToken}&amp;loading=async&amp;libraries=places&amp;callback=start&amp;v=weekly" onerror="fail()"></script>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${provider.label}</title>
<style>
body { margin:0; font:16px/1.4 system-ui,sans-serif; color:#20251f }
header { padding:12px 16px; background:#f7f5ef; overflow-wrap:anywhere }
button { font:inherit; border:0; padding:10px 14px; border-radius:20px; background:#e5eddf; color:#284734; margin-top:8px }
#status { font-size:14px; color:#454c44 }
#card { width:100%; min-height:65vh }
gmp-place-search, gmp-place-details { width:100%; max-width:100% }
[hidden] { display:none !important }
</style></head><body>
<header><strong id="venue"></strong><div role="status" id="status">Looking up listings…</div>
<button hidden id="change"></button></header>
<main><div id="results"></div><div id="card" hidden></div></main>
<script>
const query = ${query};
const center = {lat:${lat}, lng:${lon}};
const message = document.getElementById("status"), change = document.getElementById("change");
const results = document.getElementById("results"), card = document.getElementById("card");
document.getElementById("venue").textContent = query;
window.ReactNativeWebView?.postMessage("loaded");
let timer = setTimeout(fail, 18000);
function show(text) { clearTimeout(timer); message.textContent = text; }
function action(label, fn) { change.hidden = false; change.textContent = label; change.onclick = fn; }
function fail() {
  show("Listing unavailable. You can still use OutRN’s venue details.");
  action("Try again", () => location.reload());
}
${apple ? appleView : googleView}
</script>${script}</body></html>`;
}

const appleView = `
async function start() {
  try {
    const response = await new mapkit.Search().search(query, {
      coordinate: new mapkit.Coordinate(center.lat, center.lng)
    });
    const matches = response.places;
    if (!matches.length) return show("No matching Apple Maps listing.");
    card.hidden = false;
    const view = new mapkit.PlaceDetail(card, matches[0], {displaysMap:true});
    function select(i) {
      if (i) view.place = matches[i];
      show("Possible match " + (i + 1) + " of " + matches.length + " · Compare the address above.");
      if (matches.length > 1) action("Next match", () => {
        const next = (i + 1) % matches.length;
        if (!next) view.place = matches[0];
        select(next);
      });
    }
    select(0);
  } catch { fail(); }
}`;

const googleView = `
window.gm_authFailure = fail;
async function start() {
  try {
    await google.maps.importLibrary("places");
    const search = document.createElement("gmp-place-search");
    search.setAttribute("selectable", "");
    const request = document.createElement("gmp-place-text-search-request");
    request.setAttribute("max-result-count", "3");
    search.append(request);
    search.addEventListener("gmp-error", fail);
    search.addEventListener("gmp-load", () => {
      show(search.places.length ? "Select the matching listing." : "No matching Google Maps listing.");
    });
    search.addEventListener("gmp-select", ({place}) => {
      if (!place?.id) return fail();
      results.hidden = true;
      card.hidden = false;
      show("Loading listing…");
      timer = setTimeout(fail, 18000);
      const detail = document.createElement("gmp-place-details");
      const target = document.createElement("gmp-place-details-place-request");
      target.setAttribute("place", place.id);
      detail.append(target, document.createElement("gmp-place-all-content"));
      detail.addEventListener("gmp-error", fail);
      detail.addEventListener("gmp-load", () => show("Selected listing"));
      card.replaceChildren(detail);
      action("All matches", () => {
        card.replaceChildren();
        card.hidden = change.hidden = true;
        results.hidden = false;
        show("Select the matching listing.");
      });
      window.scrollTo(0,0);
    });
    results.append(search);
    request.locationBias = {center, radius:500};
    request.textQuery = query;
  } catch { fail(); }
}`;
