import { describe, expect, it } from "vitest";
import type { Note, RecommendationItem } from "@outrn/contracts";
import { scenarios } from "@outrn/contracts/fixtures";
import { activityHighlight, cardHighlight, outingIdea } from "./activity-highlight";
import { actionLabel } from "./presentation";

const zone = "America/New_York";
const examples = scenarios.find((s) => s.id === "events")!.pages[0]!.items;
const show = examples.find((i) => i.kind === "event")!;
const venue = examples.find((i) => i.kind === "venue")!;
const reason = (code: string, text: string, required = false): Note =>
  ({ code, text, required, params: {} });
const highlight = (patch: Partial<RecommendationItem>) =>
  activityHighlight({ ...venue, ...patch }, zone);

describe("Now card highlight", () => {
  it("keeps the hero clear for Scout and full venue tips in the details", () => {
    const destination = { ...venue, reasons: [reason("DESTINATION", "a lakeside trail")] };
    expect(cardHighlight(destination, zone, false)).toBe("A lakeside trail");
    expect(cardHighlight(destination, zone, true)).toBeUndefined();
    const guide = { ...venue, reasons: [reason("OUTING_IDEA", "Paint a mug. Pick it up next week.")] };
    expect(cardHighlight(guide, zone, false)).toBeUndefined();
    expect(cardHighlight(guide, zone, true)).toBeUndefined();
    const delayed = { ...guide, reasons: [...guide.reasons, reason("WAIT_FOR_OPENING", "opens at 11am")] };
    expect(cardHighlight(delayed, zone, true)).toBe("Opens at 11am");
    expect(cardHighlight(show, zone, true, 0)).toBe("Starts 7:30 PM · Delancey Playhouse");
  });

  it("shows the scheduled departure and opening ahead of the venue pitch without hiding booking or checks", () => {
    const waiting: RecommendationItem = {
      ...venue, status: "ready", callToAction: "go",
      reasons: [reason("DESTINATION", "a gallery"), reason("WAIT_FOR_OPENING", "opens at 11am")],
      plan: [{ kind: "leave", text: "Leave at 10:50am", at: "2026-10-03T14:50:00Z", isEstimate: false }],
    };
    expect(highlight(waiting)).toBe("Opens at 11am");
    expect(actionLabel(waiting)).toBe("Leave at 10:50am");
    expect(actionLabel({ ...waiting, plan: [] })).toBe("Opens later");
    expect(actionLabel({ ...waiting, callToAction: "book" })).toBe("Book first");
    expect(actionLabel({ ...waiting, status: "check_first" })).toBe("Check first");
    expect(actionLabel({ ...waiting, callToAction: "check" })).toBe("Check first");
    expect(actionLabel({ ...waiting, reasons: [] })).toBe("Go now");
  });

  it("uses the supplied outing idea before subtypes, unless opening is delayed", () => {
    const idea = reason("OUTING_IDEA", "Play glow-in-the-dark mini golf, then try the mini bowling lanes.");
    const subtype = { id: "miniature_golf", label: "Miniature golf" };
    expect(highlight({ subtype, reasons: [idea] })).toBe(`OutRN idea · ${idea.text}`);
    expect(highlight({ subtype, reasons: [idea, reason("WAIT_FOR_OPENING", "opens at 11am")] })).toBe("Opens at 11am");
    expect(highlight({ subtype, reasons: [{ ...idea, required: true }] })).toBe("Miniature golf");
  });

  it("keeps a full editorial idea in the plan even when the hero needs the opening time", () => {
    const text = "Start upstairs with a round of glow-in-the-dark mini golf then head to the arcade. Bring your ID for a discount and check entry times first.";
    const idea = { ...reason("OUTING_IDEA", text), params: { isEstimate: true } };
    const item = { ...venue, reasons: [idea, reason("WAIT_FOR_OPENING", "opens at 11am")] };
    expect(text).toHaveLength(140);
    expect(highlight(item)).toBe("Opens at 11am");
    expect(outingIdea(item)).toBe(`OutRN idea · ${text}`);
    expect(highlight({ reasons: [idea] })).toBe(outingIdea(item));
    expect(outingIdea({ ...venue, reasons: [{ ...idea, required: true }] })).toBeUndefined();
  });

  it("keeps the event time on the card and its entry reminder in the plan", () => {
    const note = reason("OUTING_IDEA", "Check for weather closures. Last entry is 7:30pm.");
    const event = { ...show, reasons: [note] };
    expect(outingIdea(event)).toBe(`OutRN idea · ${note.text}`);
    expect(activityHighlight(event, zone, 0)).toBe(activityHighlight(show, zone, 0));
    expect(outingIdea()).toBeUndefined();
  });

  it("keeps useful supporting reasons and uncertainty when there is no specific activity", () => {
    expect(highlight({ reasons: [reason("LIKELY_OPEN", "most similar venues list these hours")] }))
      .toBe("Most similar venues list these hours");
    expect(highlight({ reasons: [reason("ACCESSIBLE_RESTROOM", "an accessible restroom")] }))
      .toBe("An accessible restroom");
    expect(highlight({ reasons: [reason("TASTE_MATCH", "matches your taste for live music")] }))
      .toBe("Matches your taste for live music");
  });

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
    expect(activityHighlight(show, zone, at - 1)).toBe("Starts 7:30 PM · Delancey Playhouse");
    expect(activityHighlight(show, zone, at)).toBe("Started at 7:30 PM · Delancey Playhouse");
    expect(activityHighlight(show, "America/Los_Angeles", at + 1)).toBe("Started at 4:30 PM · Delancey Playhouse");
    expect(activityHighlight({ ...show, event: null }, zone, at)).toBe(show.placeName);
  });
});
