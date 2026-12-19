// Explicit first import only. Never fall back to the public Overpass server in the cloud.
import { closeDb, getArea, getDb, loadParkingRule } from "../packages/db/dist/index.js";
import { catalogConfigIssue, ingestExtentFor, ingestOsmArea } from "../packages/ingest/dist/index.js";
import { loadAreaFromFile, osmDataAgeDays, OSM_MAX_DATA_AGE_DAYS } from "../packages/sources/dist/index.js";

const areaSlug = process.argv[2];
const db = getDb();
try {
  const area = await getArea(db, areaSlug);
  const options = { areaSlug, scheduled: true, log: console.log };
  if (process.env.OVERPASS_URL?.trim()) {
    const issue = catalogConfigIssue("osm", process.env);
    if (issue) throw new Error(issue);
  } else {
    const file = "fixtures/live/" + areaSlug + ".json";
    const { response, extent } = await loadAreaFromFile(file);
    const age = osmDataAgeDays(response, new Date());
    const required = ingestExtentFor(area, await loadParkingRule(db, areaSlug));
    if (response.remark?.trim() || age === null || age > OSM_MAX_DATA_AGE_DAYS ||
        !extent || Math.abs(extent.lat - area.lat) > 0.00001 || Math.abs(extent.lon - area.lon) > 0.00001 ||
        extent.radiusM < required.radiusM) {
      throw new Error("Supply a fresh full-area capture for " + areaSlug + " or set a dedicated OVERPASS_URL.");
    }
    options.fromFile = file;
  }
  const result = await ingestOsmArea(db, options);
  if (result.behindOsmBase) throw new Error("Snapshot behind the existing catalog for " + areaSlug);
} finally {
  await closeDb();
}
