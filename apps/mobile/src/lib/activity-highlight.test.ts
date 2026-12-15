import { describe, expect, it } from "vitest";
import type { Note, RecommendationItem } from "@outrn/contracts";
import { scenarios } from "@outrn/contracts/fixtures";
import { activityHighlight } from "./activity-highlight";

const zone = "America/New_York";
const examples = scenarios.find((s) => s.id === "events")!.pages[0]!.items;
const show = examples.find((i) => i.kind === "event")!;
const venue = examples.find((i) => i.kind === "venue")!;
const reason = (code: string, text: string, required = false): Note =>
  ({ code, text, required, params: {} });
const highlight = (patch: Partial<RecommendationItem>) =>
  activityHighlight({ ...venue, ...patch }, zone);

describe("Now card highlight", () => {
  it("keeps a concrete outing detail ahead of travel, fit and generic preference text", () => {
    expect(highlight({ reasons: [
      reason("SHORT_TRAVEL", "a short drive"),
      reason("TASTE_MATCH", "matches your taste for the outdoors"),
      reason("DESTINATION", "trails around two lakes"),
    ] })).toBe("Trails around two lakes");
    expect(highlight({ reasons: [reason("HAPPY_HOUR", "happy hour until 7pm")] }))
      .toBe("Happy hour until 7pm");
    expect(highlight({ reasons: [reason("ENOUGH_TIME", "plenty of time")] })).toBeUndefined();
  });

  it("only shows a timed sunset when the API supplies it", () => {
    const reasons = [reason("SUNSET_WINDOW", "sunset window")];
    const sunset = { kind: "sunset", at: "2026-10-03T22:34:00Z", isEstimate: false, text: "Sunset at 6:34pm" };
    expect(highlight({ reasons, plan: [sunset] })).toBe("Sunset at 6:34pm");
    expect(highlight({ reasons, plan: [] })).toBe("Sunset window");
    expect(highlight({ reasons: [], plan: [sunset] })).toBeUndefined();
  });

  it("names specific activities without claiming that a slot is available", () => {
    for (const [id, label] of [
      ["escape_game", "Escape game"], ["miniature_golf", "Miniature golf"],
      ["ice_rink", "Ice rink"], ["arcade_bar", "Arcade bar"],
    ]) {
      expect(highlight({ subtype: { id, label }, status: "check_first" })).toBe(label);
    }
  });

  it("avoids repeating the title, category, fact chips, mandatory reasons and caveats", () => {
    const subtype = { id: "ice_rink", label: "Ice rink" };
    expect(highlight({ subtype, name: "Sample Ice Rink" })).toBeUndefined();
    expect(highlight({ subtype: venue.category })).toBeUndefined();
    expect(highlight({ subtype, features: [subtype] })).toBeUndefined();
    expect(highlight({ reasons: [reason("DESTINATION", "a nature preserve", true)] })).toBeUndefined();
    expect(highlight({ subtype, caveats: [reason("CHECK", "Ice rink.", true)] })).toBeUndefined();
  });

  it("shows the venue and local start time without promising entry after the start", () => {
    const at = Date.parse(show.event!.startsAt);
    expect(activityHighlight(show, zone, at - 1)).toBe("7:30 PM · Delancey Playhouse");
    expect(activityHighlight(show, zone, at)).toBe("Started at 7:30 PM · Delancey Playhouse");
    expect(activityHighlight(show, "America/Los_Angeles", at + 1)).toBe("Started at 4:30 PM · Delancey Playhouse");
    expect(activityHighlight({ ...show, event: null }, zone, at)).toBe(show.placeName);
  });
});
