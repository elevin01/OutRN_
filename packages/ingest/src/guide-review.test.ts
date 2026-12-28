import { describe, expect, it } from "vitest";
import { fromLocal } from "@outrn/core";
import { GUIDE } from "./guide-data.js";
import { guideReview } from "./guide-review.js";

describe("offline local guide review", () => {
  it("counts the last published day inclusively and rolls the review window at New York midnight", () => {
    // Anchor to the source so rolling its reviewed date forward needs no matching test edit.
    const v = GUIDE.find((entry) => entry.sources?.length)!;
    const expires = fromLocal(v.through, 1440, "America/New_York");
    const window = fromLocal(v.through, -7 * 1440, "America/New_York");
    const entryAt = (at: Date) => guideReview(at).items.find((r) => r.kind === "hours and tip" && r.name === v.name);
    expect(entryAt(new Date(+window - 1))).toBeUndefined();
    expect(entryAt(window)).toMatchObject({ area: v.area, expires, expired: false, sources: [v.url, ...v.sources!] });
    expect(guideReview(window).summary).toContain(v.area);
    expect(entryAt(new Date(+expires - 1))?.expired).toBe(false);
    expect(entryAt(expires)?.expired).toBe(true);
  });

  it("reports the last renewed public session once and preserves its source after the schedule has ended", () => {
    const end = new Date("2027-01-10T20:00:00Z");
    const before = guideReview(new Date(+end - 1000));
    const skating = (r: { kind: string; sources: string[] }) => r.kind === "season" && r.sources.includes("https://www.yonkersny.gov/463/Public-Skating");
    const seasons = before.items.filter(skating);
    expect(seasons).toHaveLength(1);
    expect(seasons[0]).toMatchObject({ expired: false, expires: end, sources: ["https://www.yonkersny.gov/463/Public-Skating"] });
    expect(guideReview(end).items.find(skating)?.expired).toBe(true);
  });

  it("flags a special session independently of the host's longer hours coverage", () => {
    const { items } = guideReview(new Date("2027-01-03T20:00:00Z"));
    expect(items.filter((r) => r.name === "Hudson River Museum")).toMatchObject([{ kind: "session", expired: true }]);
    const lights = items.find((r) => r.name.includes("Walled Garden"));
    expect(lights).toMatchObject({ kind: "season", expires: new Date("2027-01-04T01:00:00Z"), expired: false });
    const tableTennis = items.find((r) => r.name === "Westchester Table Tennis Center");
    expect(tableTennis).toMatchObject({ kind: "hours and tip", expires: new Date("2027-01-11T05:00:00Z"), expired: false });
  });

  it("keeps the dated New Rochelle matinee link available for review after its start", () => {
    const start = new Date("2027-01-10T16:35:00Z");
    const link = "https://www.fandango.com/regal-new-roc-4dx-imax-and-rpx-aanlc/theater-page?date=2027-01-10";
    const entry = (at: Date) => guideReview(at).items.find(item => item.sources.includes(link));
    expect(entry(new Date(+start - 1))).toMatchObject({
      area: "new_rochelle", kind: "season", name: "Film: The Iron Giant", expires: start, expired: false,
    });
    expect(entry(start)?.expired).toBe(true);
  });
});
