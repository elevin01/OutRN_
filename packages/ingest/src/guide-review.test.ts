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

  it("reports the last public session once and preserves its source after the schedule has ended", () => {
    const before = guideReview(new Date("2026-12-23T16:59:59Z"));
    const skating = (r: { kind: string; sources: string[] }) => r.kind === "season" && r.sources.includes("https://www.yonkersny.gov/463/Public-Skating");
    const seasons = before.items.filter(skating);
    expect(seasons).toHaveLength(1);
    const end = new Date("2026-12-23T17:00:00Z");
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
});
