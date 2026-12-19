import { describe, expect, it, vi } from "vitest";
import { fetchArea } from "@outrn/sources";
import { catalogConfigIssue, catalogJobs } from "../src/catalog.js";
import { checkScheduledSnapshot } from "../src/pipeline.js";

vi.mock("../../sources/src/fetch.js", async (original) => ({
  ...(await original<typeof import("../../sources/src/fetch.js")>()),
  guardedFetch: async () => ({ text: JSON.stringify({ remark: "runtime error: timeout", elements: [{ type: "node", id: 1 }] }) }),
}));

describe("scheduled catalog", () => {
  it("only schedules served areas, independently even when the feed is shared", () => {
    const jobs = catalogJobs([{ slug: "a", launch_state: "test" }, { slug: "b", launch_state: "live" },
      { slug: "c", launch_state: "paused" }, { slug: "d", launch_state: "ingest_only" }]);
    expect(jobs.map((j) => j.id)).toEqual(["osm:a", "overture:a", "photos:a", "destinations:a", "osm:b", "overture:b", "photos:b", "destinations:b"]);
    expect(jobs.every((j) => j.areaSlug && j.everyMinutes >= 1440)).toBe(true);
  });
  it("requires a contact and keeps automated OSM off the public default", () => {
    const env = { OUTRN_USER_AGENT: "test (contact: ops@test.org)", OVERPASS_URL: "https://overpass-api.de/api/interpreter" };
    expect(catalogConfigIssue("osm", env)).toContain("dedicated");
    expect(catalogConfigIssue("osm", { ...env, OVERPASS_URL: "http://mirror:9000/" })).toBeNull();
    expect(catalogConfigIssue("wikimedia", env)).toBeNull();
    expect(catalogConfigIssue("overture", { OUTRN_USER_AGENT: "local@example.invalid" })).toContain("contact");
  });
  it("preserves the last good area on missing, truncated or undated input", async () => {
    expect(() => checkScheduledSnapshot(0, 0, new Date())).toThrow();
    expect(() => checkScheduledSnapshot(500, 349, new Date())).toThrow();
    expect(() => checkScheduledSnapshot(500, 500, null)).toThrow();
    expect(() => checkScheduledSnapshot(500, 350, new Date())).not.toThrow();
    await expect(fetchArea({ lat: 41, lon: -73 }, 1000)).rejects.toThrow("incomplete response");
  });
});
