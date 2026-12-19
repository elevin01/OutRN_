import { isServedArea, type ServiceAreaRow } from "@outrn/db";
import { ingestOsmArea } from "./pipeline.js";
import { ingestOverture } from "./overture.js";
import { ingestPhotos } from "./photos.js";
import { ingestDestinations } from "./destinations.js";
import type { RefreshJob } from "./refresh.js";

const day = 24 * 60;

/** Heavy imports run separately from hourly venue and event checks. Each (area, feed) owns
 * its retry and success times, including when a cron invocation selects just one area. */
export function catalogJobs(areas: Pick<ServiceAreaRow, "slug" | "launch_state">[]): RefreshJob[] {
  return areas.filter(isServedArea).flatMap(({ slug: areaSlug }): RefreshJob[] => [
    {
      id: "osm:" + areaSlug, areaSlug, sourceId: "osm", everyMinutes: day,
      title: "OpenStreetMap venues, closures, contacts, hours and parking",
      needs: ["OVERPASS_URL", "OUTRN_USER_AGENT"],
      run: async (db, log) => {
        const result = await ingestOsmArea(db, { areaSlug, log, scheduled: true });
        if (result.behindOsmBase) throw new Error("OSM mirror behind the stored snapshot");
        return result.fetched + " records · " + result.raw.changed + " changed";
      },
    },
    {
      id: "overture:" + areaSlug, areaSlug, sourceId: "overture", everyMinutes: 7 * day,
      title: "Overture venues, contact details and operating status",
      needs: ["OUTRN_USER_AGENT"],
      run: async (db, log) => {
        const result = await ingestOverture(db, { areaSlug, log });
        return result.release + " · " + result.venues.matched + " matched · " + result.claims.closed + " closed";
      },
    },
    {
      id: "photos:" + areaSlug, areaSlug, sourceId: "wikimedia", everyMinutes: 7 * day,
      title: "Wikidata and Commons venue photos and credits",
      needs: ["OUTRN_USER_AGENT"],
      run: async (db, log) => {
        const result = await ingestPhotos(db, { areaSlug, log });
        return result.photos + " photos across " + result.withPhotos + " venues";
      },
    },
    {
      id: "destinations:" + areaSlug, areaSlug, sourceId: "curated", everyMinutes: 14 * day,
      title: "Wider-area Overture destinations",
      needs: ["OUTRN_USER_AGENT"],
      run: async (db, log) => {
        const result = await ingestDestinations(db, { areaSlug, log });
        return result.release + " · " + result.venues.added + " added · " + result.missing.length + " missing";
      },
    },
  ]);
}

export function catalogConfigIssue(source: string, env: Readonly<Record<string, string | undefined>>): string | null {
  if (!env["OUTRN_USER_AGENT"]?.trim() || /(?:\.invalid|you@example\.com)/i.test(env["OUTRN_USER_AGENT"])) return "set a real OUTRN_USER_AGENT with contact information";
  if (source !== "osm") return null;
  const endpoint = env["OVERPASS_URL"]?.trim();
  if (!endpoint || !URL.canParse(endpoint)) return "set OVERPASS_URL to a dedicated Overpass endpoint";
  const url = new URL(endpoint);
  if (!["https:", "http:"].includes(url.protocol) || /(^|\.)overpass-api\.de\.?$/i.test(url.hostname)) {
    return "use a dedicated Overpass endpoint for scheduled reads";
  }
  return null;
}
