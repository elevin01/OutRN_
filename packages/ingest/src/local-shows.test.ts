import { describe, expect, it } from "vitest";
import { isInterest, websiteUrl } from "@outrn/core";
import { localShows } from "./local-shows.js";
import { guideEvents, seasonalEvents } from "./seasonal.js";
import { guideReview } from "./guide-review.js";

const areas = ["white_plains", "bronxville", "yonkers", "les"];
const now = new Date("2026-12-15T19:00:00Z");

describe("dated local programs", () => {
  it("keeps each event in one area and imports it alongside that area's existing sessions", () => {
    const records = areas.flatMap((area) => guideEvents(now, area));
    expect(records).toHaveLength(localShows(now).length + areas.flatMap((a) => seasonalEvents(now, a)).length);
    expect(new Set(records.map((r) => r.id)).size).toBe(records.length);
    for (const e of localShows(now)) {
      expect(websiteUrl(e.url!)).toBeTruthy();
      expect(e.evidence).toBeTruthy();
      expect(e.kinds?.every(isInterest)).toBe(true);
      expect(e.tip!.length).toBeLessThanOrEqual(125);
      expect(e.admission).not.toBe("walk_in");
      const expiry = new Date(e.end ?? e.start);
      expect(localShows(new Date(+expiry - 1)).some((r) => r.id === e.id)).toBe(true);
      expect(localShows(expiry).some((r) => r.id === e.id)).toBe(false);
    }
  });

  it("keeps the planetarium singalong on published weekends and flags the family audience", () => {
    const sky = localShows(now).filter((e) => e.id.startsWith("show:little-skywatchers:"));
    expect(sky.find((e) => e.start === "2026-12-20T16:30:00.000Z")).toMatchObject({
      end: "2026-12-20T17:00:00.000Z", forKids: true, admission: "ticket",
    });
    expect(sky.some((e) => e.start >= "2026-12-26" && e.start < "2027-01-09")).toBe(false);
  });

  it("treats a billed start as the last opportunity when no finish was published", () => {
    const gig = localShows(now, "les").find((e) => e.kinds?.includes("live_music"))!;
    expect(gig).toMatchObject({ end: null, minAge: 21 });
    const last = localShows(now, "les").filter((e) => e.title === gig.title).at(-1)!;
    expect(guideReview(new Date(last.start)).items.find((r) => r.name === last.title)).toMatchObject({ expired: true, area: "les" });
    const set = localShows(now, "white_plains").find((e) => e.typicalMinutes)!;
    expect(set).toMatchObject({ end: null, typicalMinutes: 60 });
  });
});
