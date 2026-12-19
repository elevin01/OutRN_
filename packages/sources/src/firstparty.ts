import { cuisineSlugs, isMenuUrlFor, fromLocal, isPublicWebHost, ownValue, type Interest, type WeeklyIntervals } from "@outrn/core";
import { guardedFetch, type RequestGate } from "./fetch.js";
import { hoursFromText, hoursLinks, microdataHours, visibleText } from "./sitehours.js";

/**
 * First-party extraction from a venue's own page. Rung 1: schema.org JSON-LD. Rung 2, for opening
 * hours: microdata and explicit schedules. The same scan finds contact and menu links.
 * No LLM. Every extracted fact carries what it was read from as evidence so a reviewer can check
 * it. Raw HTML is never retained.
 *
 * Rung 3, for events only: Claude over the page's visible text, each event checked against the page's
 * own words before it is believed (ingest/site-ai.ts). Not for hours.
 */

export type ExtractionStatus = "stated" | "not_stated" | "ambiguous";

export interface ExtractedFact {
  attribute: "address" | "cuisine" | "menu_preview" | "links" | "opening_hours" | "price" | "phone" | "name" | "admission" | "business_status";
  value: unknown;
  evidence: string;
  status: ExtractionStatus;
  /** How it was read: structured data the venue published for machines, or its words for people. */
  method?: "jsonld" | "microdata" | "text";
}

/** What schema.org says an event is, as interests: a MusicEvent is live music. Event, SocialEvent and the like say nothing. */
export const EVENT_TYPE_INTERESTS: Readonly<Record<string, Interest>> = {
  MusicEvent: "live_music",
  ComedyEvent: "comedy",
  TheaterEvent: "theatre",
  DanceEvent: "theatre",
  ScreeningEvent: "film",
  VisualArtsEvent: "art",
  ExhibitionEvent: "art",
  LiteraryEvent: "books",
  EducationEvent: "books",
  Festival: "festivals",
  FoodEvent: "food",
  SportsEvent: "sports",
  SaleEvent: "markets",
};

export interface ExtractedEvent {
  title: string;
  /** What it is, from its schema.org types (empty when they say nothing). */
  kinds: Interest[];
  start: Date;
  end: Date | null;
  status: "scheduled" | "cancelled" | "sold_out";
  /** An aggregate offer with only lowPrice carries max: null. */
  price: { min?: number; max?: number | null; currency: string; free?: boolean } | null;
  url: string | null;
  evidence: string;
  /** Its schema.org types ("MusicEvent", "TheaterEvent"), at most four. */
  types: string[];
  /** A date with no time: the whole day. */
  allDay: boolean;
  /** It says it is free to attend (isAccessibleForFree), which a price of 0 does not. */
  free: boolean;
  /** Where it says it is held, a line each (the place's name, its street, its town); empty when it says nothing. */
  location: string[];
  /** The youngest it admits, from its typicalAgeRange ("21+"; "All ages" is 0), or null when it says no age. */
  minAge: number | null;
}

/**
 * Where a site lists its events for machines, as found on the page: The Events Calendar's REST API
 * (WordPress), an iCalendar feed it links, or a page of its own for events (read for its JSON-LD).
 */
export interface EventsFeed {
  format: "tec" | "ical" | "page";
  url: string;
  /** A download inferred from an anchor may cover only a selection of the site's events. */
  inferred?: true;
}

export interface FirstPartyExtraction {
  url: string;
  fetchedAt: Date;
  facts: ExtractedFact[];
  events: ExtractedEvent[];
  /** JSON-LD blocks found (for diagnostics) */
  blocks: number;
  types: string[];
  /** Links to where the site states its hours, best first (only when this page states none). */
  hoursLinks?: string[];
  /** Where the site lists its events, when the page shows one (see eventsFeedOf). */
  eventsFeed?: EventsFeed;
}

const DAY_INDEX: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  su: 0, mo: 1, tu: 2, we: 3, th: 4, fr: 5, sa: 6,
};

function dayFromSchema(v: unknown): number[] {
  const list = Array.isArray(v) ? v : [v];
  const out: number[] = [];
  for (const d of list) {
    if (typeof d !== "string") continue;
    const key = d.split("/").pop()!.toLowerCase();
    const idx = ownValue(DAY_INDEX, key);
    if (idx !== undefined) out.push(idx);
  }
  return out;
}

function hhmmToMinutes(s: unknown): number | null {
  if (typeof s !== "string") return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 24 || mi > 59) return null;
  return h * 60 + mi;
}

const LD_JSON_TYPE = /\btype\s*=\s*["']application\/ld\+json["']/i;

/**
 * JSON-LD blocks in a page. The page is untrusted and up to the fetch cap (3 MB), so this is one
 * forward scan: each `<script` is visited once and the next search starts after its `</script>`.
 * (The single regex this replaces backtracked quadratically: minutes on a crafted 3 MB page.)
 */
export function extractJsonLdBlocks(html: string): unknown[] {
  const out: unknown[] = [];
  const open = /<script\b/gi;
  const close = /<\/script>/gi;
  let tag: RegExpExecArray | null;
  while ((tag = open.exec(html))) {
    const attrsStart = tag.index + tag[0].length;
    const tagEnd = html.indexOf(">", attrsStart);
    if (tagEnd === -1) break;
    close.lastIndex = tagEnd + 1;
    const end = close.exec(html);
    if (!end) break;
    open.lastIndex = close.lastIndex;
    if (!LD_JSON_TYPE.test(html.slice(attrsStart, tagEnd))) continue;
    const body = html.slice(tagEnd + 1, end.index).trim();
    if (!body || body.length > 200_000) continue;
    try {
      out.push(JSON.parse(body));
    } catch {
      // Some sites ship trailing commas or comments; skip rather than guess.
    }
  }
  return out;
}

function flattenGraph(node: unknown, acc: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(node)) {
    for (const n of node) flattenGraph(n, acc);
    return acc;
  }
  if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if (Array.isArray(o["@graph"])) flattenGraph(o["@graph"], acc);
    if (o["@type"]) acc.push(o);
    for (const k of ["location", "subEvent", "event", "mainEntity"]) if (o[k]) flattenGraph(o[k], acc);
  }
  return acc;
}

function typesOf(o: Record<string, unknown>): string[] {
  const t = o["@type"];
  return (Array.isArray(t) ? t : [t]).filter((x): x is string => typeof x === "string").map((x) => x.split("/").pop()!);
}

const BUSINESS_TYPES = new Set([
  "LocalBusiness", "Restaurant", "CafeOrCoffeeShop", "BarOrPub", "Bakery", "IceCreamShop", "FoodEstablishment",
  "Museum", "ArtGallery", "MovieTheater", "PerformingArtsTheater", "MusicVenue", "Library", "BookStore", "Store",
  "TouristAttraction", "Park", "NightClub", "Organization", "EntertainmentBusiness", "Winery", "Brewery",
  "BowlingAlley", "Casino", "AmusementPark",
]);

export function openingHoursFromSpec(spec: unknown): { weekly: WeeklyIntervals; evidence: string } | null {
  const list = Array.isArray(spec) ? spec : [spec];
  const weekly: WeeklyIntervals = [];
  for (const s of list) {
    if (!s || typeof s !== "object") continue;
    const o = s as Record<string, unknown>;
    if (o["validFrom"] || o["validThrough"]) continue; // date-bounded exceptions: handle separately later
    const days = dayFromSchema(o["dayOfWeek"]);
    const open = hhmmToMinutes(o["opens"]);
    const close = hhmmToMinutes(o["closes"]);
    if (!days.length || open === null || close === null) continue;
    for (const d of days) weekly.push({ weekday: d, startMin: open, endMin: close <= open ? close + 1440 : close });
  }
  if (!weekly.length) return null;
  return { weekly, evidence: JSON.stringify(list).slice(0, 2000) };
}

function priceFromOffers(list: readonly unknown[]): ExtractedEvent["price"] {
  let min = Infinity;
  let max = 0;
  let starting = false;
  let currency: string | undefined;
  const amount = (value: unknown) => typeof value === "number" ? value :
    typeof value === "string" && /^\d+(?:\.\d{1,2})?$/.test(value.trim()) ? Number(value) : NaN;
  for (const o of list) {
    if (!o || typeof o !== "object") continue;
    const r = o as Record<string, unknown>;
    const aggregate = r["lowPrice"] != null;
    const low = amount(aggregate ? r["lowPrice"] : r["price"]);
    if (!Number.isFinite(low) || low < 0) continue;
    const high = aggregate && r["highPrice"] != null ? amount(r["highPrice"]) : low;
    if (!Number.isFinite(high) || high < low) return null;
    const unit = typeof r["priceCurrency"] === "string" ? r["priceCurrency"].trim().toUpperCase() : "USD";
    if (currency !== undefined && unit !== currency) return null;
    currency = unit;
    if (aggregate && r["highPrice"] == null) starting = true;
    min = Math.min(min, low);
    max = Math.max(max, high);
  }
  if (!currency || !Number.isFinite(min)) return null;
  return max === 0 && !starting ? { currency, free: true } : { min, max: starting ? null : max, currency };
}

/**
 * schema.org's openingHours text as OSM's opening_hours syntax, which it nearly is: sites write
 * "Mo 09:00 - 23:00 Tu 09:00 - 23:00" (no separator between days, spaces around the dash). Whether
 * the result reads is the caller's to check.
 */
export function osmHoursFromSchema(s: string): string {
  // Spaces first: `\s*-` over a long run of spaces is tried from each of them (quadratic).
  return s
    .replace(/\s+/g, " ")
    .replace(/ ?[-–] ?(?=\d)/g, "-")
    .replace(/(\d{2}:\d{2}) (?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/g, "$1; ")
    .trim();
}

/** The most events one page may add, and the longest title kept: a page is untrusted and may list thousands. */
const MAX_EVENTS_PER_PAGE = 100;
const MAX_TITLE = 200;

/**
 * A schema.org date as an instant: one with an offset as it says; a date and time without one in
 * the venue's zone (sites write "2026-10-24T19:30", meaning their own clock); a date alone is the
 * whole day, from local midnight.
 */
export function schemaDate(v: unknown, timeZone: string): { at: Date; allDay: boolean } | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  // A calendar date and a clock time, or nothing (a date library would roll "2026-13-40" into 2027).
  const parts = /^\d{4}-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
  if (!parts || +parts[1]! < 1 || +parts[1]! > 12 || +parts[2]! < 1 || +parts[2]! > 31 || (parts[3] !== undefined && (+parts[3] > 23 || +parts[4]! > 59))) return null;
  // A day the month does not have ("2026-02-30", "2026-04-31") is no date, not the 2nd of the next.
  if (new Date(Date.UTC(Number(s.slice(0, 4)), +parts[1]! - 1, +parts[2]!)).getUTCDate() !== +parts[2]!) return null;
  const day = /^(\d{4}-\d{2}-\d{2})$/.exec(s);
  if (day) {
    const at = fromLocal(day[1]!, 0, timeZone);
    return Number.isNaN(at.getTime()) ? null : { at, allDay: true };
  }
  const local = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(s);
  const at = local ? fromLocal(local[1]!, Number(local[2]) * 60 + Number(local[3]), timeZone) : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/.test(s) ? new Date(s) : null;
  return at && !Number.isNaN(at.getTime()) ? { at, allDay: false } : null;
}

const FOOD_TYPES = new Set(["Restaurant", "CafeOrCoffeeShop", "BarOrPub", "Bakery", "IceCreamShop", "FoodEstablishment"]);
const listOf = (v: unknown): unknown[] => Array.isArray(v) ? v : v == null ? [] : [v];
function record(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
}

/** Use only a single establishment's own embedded menu. Never treat a dish as the cost of a visit. */
function foodFacts(node: Record<string, unknown>, site: string): ExtractedFact[] {
  const facts: ExtractedFact[] = [];
  const values = cuisineSlugs(listOf(node.servesCuisine).filter((v) => typeof v === "string").join(";"));
  if (values.length) facts.push({ attribute: "cuisine", value: { values }, evidence: "servesCuisine " + values.join(", "), status: "stated" });
  const menus = listOf(node.hasMenu ?? node.menu);
  const items = new Map<string, { name: string; cents: number }>();
  const ambiguous = new Set<string>();
  for (const entry of menus.slice(0, 8)) {
    const menu = record(entry);
    const href = typeof entry === "string" ? entry : menu.url;
    if (typeof href === "string" && /^(?:https:\/\/|\/[^/])/i.test(href) && !facts.some((f) => f.attribute === "links")) {
      try {
        const target = new URL(href, site).href;
        if (target.length <= 500 && isMenuUrlFor(target, site))
          facts.push({ attribute: "links", value: { menu: target }, evidence: "Menu " + target, status: "stated" });
      } catch { /* An invalid URL says nothing about the dishes. */ }
    }
    for (const section of [menu, ...listOf(menu.hasMenuSection).slice(0, 24).map(record)]) {
      for (const item of listOf(section.hasMenuItem).slice(0, 80)) {
        const dish = record(item);
        const name = typeof dish.name === "string" ? dish.name.replace(/\s+/g, " ").trim() : "";
        const offers = listOf(dish.offers);
        const offer = record(offers[0]);
        if (!name || name.length > 65 || /[<>\x00-\x1f]/.test(name) || offers.length !== 1 ||
          offer.priceCurrency !== "USD" || (offer.availability && !/^(?:https?:\/\/schema\.org\/)?InStock$/.test(String(offer.availability))) ||
          offer.validFrom || offer.validThrough || offer.priceValidUntil || offer.eligibleQuantity ||
          (typeof offer.price !== "string" && typeof offer.price !== "number") ||
          !/^\d{1,4}(?:\.\d{1,2})?$/.test(String(offer.price))) continue;
        const cents = Math.round(Number(offer.price) * 100);
        if (cents <= 0 || cents > 100_000) continue;
        const key = name.toLowerCase();
        if (items.has(key) && items.get(key)!.cents !== cents) ambiguous.add(key);
        items.set(key, { name, cents });
      }
    }
  }
  const sample = [...items].filter(([key]) => !ambiguous.has(key)).slice(0, 3).map(([, dish]) => dish);
  if (sample.length) facts.push({ attribute: "menu_preview", value: { items: sample }, evidence: "hasMenuItem USD cents " + JSON.stringify(sample), status: "stated" });
  return facts;
}

export function extractFromJsonLd(blocks: unknown[], url: string, fetchedAt: Date, timeZone = "America/New_York"): FirstPartyExtraction {
  const nodes = flattenGraph(blocks);
  const facts: ExtractedFact[] = [];
  const restaurants = nodes.filter((n) => typesOf(n).some((t) => FOOD_TYPES.has(t)));
  if (restaurants.length === 1) facts.push(...foodFacts(restaurants[0]!, url));
  const events: ExtractedEvent[] = [];
  const types = new Set<string>();
  for (const n of nodes) {
    const ts = typesOf(n);
    ts.forEach((t) => types.add(t));
    if (ts.some((t) => BUSINESS_TYPES.has(t))) {
      if (typeof n["name"] === "string") facts.push({ attribute: "name", value: { value: n["name"] }, evidence: `"name": ${JSON.stringify(n["name"])}`, status: "stated" });
      if (typeof n["telephone"] === "string") facts.push({ attribute: "phone", value: { value: n["telephone"] }, evidence: `"telephone": ${JSON.stringify(n["telephone"])}`, status: "stated" });
      const spec = n["openingHoursSpecification"];
      const parsed = spec ? openingHoursFromSpec(spec) : null;
      if (parsed) facts.push({ attribute: "opening_hours", value: { weekly: parsed.weekly }, evidence: parsed.evidence, status: "stated", method: "jsonld" });
      else if (typeof n["openingHours"] === "string" || Array.isArray(n["openingHours"])) {
        const s = (Array.isArray(n["openingHours"]) ? (n["openingHours"] as unknown[]).filter((x) => typeof x === "string").join("; ") : (n["openingHours"] as string)).trim();
        // An empty value (a site template's placeholder) states nothing, and a page of text is no hours.
        if (/\d/.test(s) && s.length <= 1000) facts.push({ attribute: "opening_hours", value: { osm: osmHoursFromSchema(s) }, evidence: `"openingHours": ${JSON.stringify(s)}`, status: "stated", method: "jsonld" });
      }
      if (typeof n["priceRange"] === "string") {
        const raw = n["priceRange"].trim();
        const tier = /^[$]{1,4}$/.test(raw) ? raw.length : 0;
        const bands: Record<number, [number, number]> = { 1: [0, 15], 2: [15, 35], 3: [35, 70], 4: [70, 150] };
        const band = bands[tier];
        const range = /^\$(\d{1,4}(?:\.\d{1,2})?)\s*[-–]\s*\$?(\d{1,4}(?:\.\d{1,2})?)$/.exec(raw);
        const explicit = range && Number(range[1]) > 0 && Number(range[2]) >= Number(range[1]);
        facts.push({
          attribute: "price",
          value: explicit ? { min: Number(range[1]), max: Number(range[2]), currency: "USD", basis: "per_person" }
            : band ? { min: band[0], max: band[1], currency: "USD", basis: "per_person", tier } : { currency: "USD", basis: "per_person", unknown: true },
          evidence: `"priceRange": ${JSON.stringify(n["priceRange"])}`,
          status: explicit || band ? "stated" : "ambiguous",
        });
      }
      if (n["acceptsReservations"] !== undefined) {
        const v = n["acceptsReservations"];
        const accepts = v === true || v === "True" || v === "true" || (typeof v === "string" && v.startsWith("http"));
        facts.push({ attribute: "admission", value: { requirement: accepts ? "reservation_available" : "walk_in" }, evidence: `"acceptsReservations": ${JSON.stringify(v)}`, status: "stated" });
      }
    }
    if (ts.some((t) => t === "Event" || t.endsWith("Event")) && events.length < MAX_EVENTS_PER_PAGE) {
      const begins = schemaDate(n["startDate"], timeZone);
      if (!begins) continue;
      const start = begins.at;
      const end = schemaDate(n["endDate"], timeZone)?.at ?? null;
      const st = typeof n["eventStatus"] === "string" ? n["eventStatus"].trim().replace(/\/$/, "").split("/").pop()! : "EventScheduled";
      // An online or postponed event no longer has this in-person start.
      const cancelled = ["EventCancelled", "EventPostponed", "EventMovedOnline"].includes(st);
      const raw = n["offers"];
      const offers = (Array.isArray(raw) ? raw : [raw]).filter((o) => o && typeof o === "object" && !Array.isArray(o));
      const remaining = offers.filter((o) => {
        const value: unknown = o["availability"];
        return typeof value !== "string" || !/^(?:https?:\/\/schema\.org\/)?(?:SoldOut|OutOfStock)\/?$/i.test(value.trim());
      });
      const soldOut = offers.length > 0 && remaining.length === 0;
      const price = priceFromOffers(soldOut ? offers : remaining);
      const free = n["isAccessibleForFree"] === true || n["isAccessibleForFree"] === "true" || n["isAccessibleForFree"] === "True";
      events.push({
        title: (typeof n["name"] === "string" ? n["name"].replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, MAX_TITLE) : "") || "(untitled event)",
        kinds: [...new Set(ts.map((t) => ownValue(EVENT_TYPE_INTERESTS, t)).filter((k): k is Interest => k !== undefined))].slice(0, 4),
        start,
        end: end && !Number.isNaN(end.getTime()) ? end : null,
        status: cancelled ? "cancelled" : soldOut ? "sold_out" : "scheduled",
        // Keep historical prices when all tiers are gone. Never advertise a sold-out tier as the cheapest ticket.
        price,
        url: typeof n["url"] === "string" ? n["url"] : null,
        evidence: JSON.stringify({ name: n["name"], startDate: n["startDate"], endDate: n["endDate"], eventStatus: n["eventStatus"], typicalAgeRange: n["typicalAgeRange"] }).slice(0, 1000),
        types: ts.filter((t) => t === "Event" || t.endsWith("Event") || t === "Festival").slice(0, 4),
        allDay: begins.allDay,
        free: free && !(offers.length > remaining.length && (price?.min ?? 0) > 0),
        location: eventLocation(n["location"]),
        minAge: typicalMinAge(n["typicalAgeRange"]),
      });
    }
  }
  return { url, fetchedAt, facts, events, blocks: blocks.length, types: [...types] };
}

/** Only one establishment on its own site. Never use an event's nested location,
 * a mailing address for a parent organization, or a shared host's footer. */
function pageContacts(html: string, x: FirstPartyExtraction, blocks: unknown[]) {
  const phones = new Set<string>();
  const menus = new Set<string>();
  const here = URL.canParse(x.url) ? new URL(x.url) : null;
  const visible = visibleText(html, (href) => {
    if (/^tel:(?:\+?1[. -]?)?[0-9 ().-]{10,22}$/i.test(href)) {
      const digits = href.slice(4).replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
      if (/^[2-9]\d{2}[2-9]\d{6}$/.test(digits)) phones.add("+1" + digits);
    }
    if (!here || !/menus?(?:[/.?#-]|$)/i.test(href)) return;
    const menu = sameSiteUrl(href, here);
    if (menu && !menu.search && menu.href.length <= 500 && /\/(?:food[-_])?menus?(?:\.(?:html?|pdf))?\/?$/i.test(menu.pathname)
      && isMenuUrlFor(menu.href, x.url)) menus.add(menu.href);
  });
  const businesses = flattenGraph(blocks).filter((n) => typesOf(n).some((t) => BUSINESS_TYPES.has(t)));
  if (businesses.length > 1 || phones.size > 1 || x.types.some((t) => t.endsWith("Event"))) return visible;
  const phone = [...phones][0];
  if (phone && !x.facts.some((f) => f.attribute === "phone"))
    x.facts.push({ attribute: "phone", value: { value: phone }, evidence: "tel:" + phone, status: "stated", method: "text" });
  const menu = [...menus][0];
  if (menu && menus.size === 1 && !x.facts.some((f) => f.attribute === "links"))
    x.facts.push({ attribute: "links", value: { menu }, evidence: "Menu link " + menu, status: "stated", method: "text" });
  const business = businesses[0];
  if (!business || typesOf(business).includes("Organization")) return visible;
  const address = record(business.address);
  const { streetAddress: street, addressLocality: city, addressRegion: state, postalCode: zip } = address;
  if (typeof street === "string" && /^\d[\w .,#'’/-]{2,100}$/.test(street) &&
      typeof city === "string" && /^[\p{L} .’'-]{2,60}$/u.test(city) &&
      typeof state === "string" && /^(NY|NJ|CT)$/i.test(state) && typeof zip === "string" && /^\d{5}(-\d{4})?$/.test(zip)) {
    const value = [street.trim(), city.trim(), state.toUpperCase() + " " + zip].join(", ");
    x.facts.push({ attribute: "address", value: { value }, evidence: "PostalAddress " + value, status: "stated", method: "jsonld" });
  }
  return visible;
}

/**
 * Everything a venue's page states: its JSON-LD; and, when that gives no hours, the hours in its
 * microdata or written in its text; and, when the page states none at all, where on the site it
 * might (hoursLinks).
 */
export function extractPage(html: string, url: string, fetchedAt: Date, opts: { text?: boolean } = {}): FirstPartyExtraction {
  const feed = eventsFeedOf(html, url);
  const blocks = extractJsonLdBlocks(html);
  const x: FirstPartyExtraction = { ...extractFromJsonLd(blocks, url, fetchedAt), ...(feed ? { eventsFeed: feed } : {}) };
  const visible = opts.text === false ? null : pageContacts(html, x, blocks);
  if (x.facts.some((f) => f.attribute === "opening_hours")) return x;
  const micro = microdataHours(html);
  if (micro.length) {
    const osm = osmHoursFromSchema(micro.join("; "));
    x.facts.push({ attribute: "opening_hours", value: { osm }, evidence: `itemprop="openingHours": ${JSON.stringify(osm)}`, status: "stated", method: "microdata" });
    return x;
  }
  // A page's own words for its hours only where they are its venue's (not a town's site, or a chain's).
  const text = visible ? hoursFromText(visible.lines, visible) : null;
  if (text) {
    x.facts.push({ attribute: "opening_hours", value: { weekly: text.weekly }, evidence: `page text: ${JSON.stringify(text.evidence)}`, status: "stated", method: "text" });
    return x;
  }
  return { ...x, hoursLinks: hoursLinks(html, url).slice(0, 3) };
}

/** One line of what a page says, as plain text: no control characters, at most `max` characters. */
const line = (v: unknown, max = 200): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Where an event says it is held: a Place's name, street and town; a plain string as it is. */
function eventLocation(v: unknown): string[] {
  const place = Array.isArray(v) ? v[0] : v;
  if (typeof place === "string") return [line(place)].filter(Boolean);
  if (!place || typeof place !== "object") return [];
  const p = place as Record<string, unknown>;
  const address = p["address"];
  const a = address && typeof address === "object" && !Array.isArray(address) ? (address as Record<string, unknown>) : null;
  return [line(p["name"]), a ? line(a["streetAddress"]) : line(address), a ? line(a["addressLocality"]) : ""].filter(Boolean).slice(0, 3);
}

/** A page of a site's own for its events, by its address: /events, /calendar, /shows, /whats-on … */
// Some studios and smaller music rooms have only a classes or lineup page.
// These are discovery hints only. A link alone never becomes an event.
const SESSION_PATH = /^\/(?:[a-z-]+\/)?(?:classes(?:-and-workshops)?|class-schedule|workshops?|drop-?ins?|open-studio|open-play|public-?skat(?:e|ing)|live-?music|music-calendar|gigs|line-?up|open-?mic|pop-?ups?)(?=\/|$)/i;
const EVENTS_PATH = /^\/(?:[a-z-]+\/)?(?:events?|calendar|shows?|whats-?on|performances?|concerts?|schedule|upcoming(?:-events)?|events?-calendar|calendar-of-events|programs?|now-?playing|showtimes?|films?|movies?|screenings?)(?=\/|$)/i;
// Look for a collection, skipping a single show's "add to calendar" file.
const CALENDAR_FILE = /^\/(?:[a-z0-9_-]+\/)?(?:events|calendar|upcoming-events|schedule|shows|concerts|performances|programs|screenings|classes|workshops|drop-ins|live-music|gigs)\.ics$/i;
// Check decoded keys on both declared and inferred feeds. A single-session
// download must never outrank the site's actual listings or serve as a full feed.
const SINGLE_EVENT_KEY = /^(?:id|uid|tribe_event_display|(?:event|show|class|workshop|gig|session|drop[-_]?in)(?:[-_]?id)?)$/i;
function singleEvent(url: URL): boolean {
  for (const key of url.searchParams.keys()) if (SINGLE_EVENT_KEY.test(key)) return true;
  return false;
}

/**
 * Where a page shows its site lists events, best first: The Events Calendar's REST API (a WordPress
 * site running it names "tribe-events" or its API), an iCalendar feed it links, or a link to a page
 * of its own for events (same site). Linear in the page: each tag is read at most 500 characters.
 */
export function eventsFeedOf(html: string, url: string): EventsFeed | undefined {
  let here: URL;
  try {
    here = new URL(url);
  } catch {
    return undefined;
  }
  if (!/^https?:$/.test(here.protocol) || here.username || here.password || !isPublicWebHost(here.hostname)) return undefined;
  here.hash = "";
  if (/\/wp-json\/tribe\/events\/v1\b|\btribe-events\b/.test(html)) return { format: "tec", url: `${here.origin}/wp-json/tribe/events/v1/events` };
  for (const m of html.matchAll(/<link\b[^<>]{0,500}>/gi)) {
    if (!/\stype\s*=\s*["']text\/calendar["']/i.test(m[0])) continue;
    const href = /\shref\s*=\s*["']([^"'<>]{1,500})["']/i.exec(m[0])?.[1];
    const to = href ? sameSiteUrl(href, here) : null;
    if (to && !singleEvent(to)) return { format: "ical", url: to.href };
  }
  let seen = 0;
  let index: URL | undefined;
  let sessions: URL | undefined;
  let detail: URL | undefined;
  for (const m of html.matchAll(/<a\b[^<>]{0,500}>/gi)) {
    if (seen++ >= 500) break;
    const href = /\shref\s*=\s*["']([^"'<>]{1,300})["']/i.exec(m[0])?.[1];
    const to = href ? sameSiteUrl(href, here) : null;
    if (!to) continue;
    if (/\.ics$/i.test(to.pathname)) {
      if (to.origin === here.origin && CALENDAR_FILE.test(to.pathname) && !singleEvent(to)) return { format: "ical", url: to.href, inferred: true };
      continue;
    }
    const calendar = EVENTS_PATH.exec(to.pathname)?.[0];
    const path = calendar ?? SESSION_PATH.exec(to.pathname)?.[0];
    if (!path) continue;
    // Keep looking for a feed. A featured show often appears above the full calendar.
    if (/^(?:\/(?:index\.(?:html?|php))?)?$/i.test(to.pathname.slice(path.length)) && !singleEvent(to)) {
      if (calendar) index ??= to;
      else sessions ??= to;
    } else detail ??= to;
  }
  const page = index ?? sessions ?? detail;
  return page && { format: "page", url: page.href };
}

/** A link on the page as an https URL on the page's own site (its www. or bare name), or null. */
function sameSiteUrl(href: string, here: URL): URL | null {
  let to: URL;
  try {
    to = new URL(href.replace(/&amp;/g, "&"), here);
  } catch {
    return null;
  }
  if ((to.protocol !== "https:" && to.protocol !== "http:") || to.username || to.password) return null;
  if (to.host.replace(/^www\./, "") !== here.host.replace(/^www\./, "")) return null;
  to.hash = "";
  if (to.protocol === "http:" && here.protocol === "https:") to.protocol = "https:";
  if (to.href === here.href || /\/private(?:[-_/]|$)/i.test(to.pathname)) return null;
  return to;
}

/**
 * The youngest an event admits, from its schema.org typicalAgeRange: "21+", "18 and over", "Ages 18-30"
 * (its lower bound), "All ages" (0). Null for anything else, and for an age over 25 (a range of years,
 * not an age limit).
 */
export function typicalMinAge(v: unknown): number | null {
  if (typeof v !== "string" || v.length > 40) return null;
  const s = v.trim().toLowerCase();
  if (/^all[\s-]*ages?$/.test(s)) return 0;
  const m = /^(?:ages?\s+)?(\d{1,2})\s*(?:\+|plus|-|–|(?:and|&)\s+(?:up|over|older)|(?:-|–|to)\s*\d{1,3})?$/.exec(s);
  return m && Number(m[1]) <= 25 ? Number(m[1]) : null;
}

/** A venue page: same-host pacing (throttleKey) is the caller's, at least `minIntervalMs` apart. */
export async function fetchAndExtract(url: string, opts: { throttleKey?: string; minIntervalMs?: number; text?: boolean; beforeRequest?: RequestGate } = {}): Promise<FirstPartyExtraction> {
  const res = await guardedFetch(url, {
    sourceId: "firstparty",
    ...(opts.throttleKey ? { throttleKey: opts.throttleKey } : {}),
    ...(opts.beforeRequest ? { beforeRequest: opts.beforeRequest } : {}),
    accept: "text/html, application/xhtml+xml",
    allowedContentTypes: ["text/html", "application/xhtml+xml"],
    maxBytes: 3 * 1024 * 1024,
    minIntervalMs: opts.minIntervalMs ?? 5000,
    retries: 1,
    timeoutMs: 20_000,
    // A site moving between its www. and bare name is the same site; anywhere else is the caller's to follow.
    sameSiteRedirects: true,
  });
  return extractPage(res.text, res.url, res.fetchedAt, opts.text === undefined ? {} : { text: opts.text });
}
