import { expect, it } from "vitest";
import { RecommendationItem } from "@outrn/contracts";
import { isInterest, validateFactValue } from "@outrn/core";
import { evaluateAll, type Candidate, type CategoryPolicy, type RequestContext } from "@outrn/engine";
import { eventFacts } from "../../ingest/src/events.js";
import { guideEvents } from "../../ingest/src/seasonal.js";
import { toItem } from "../src/map/item.js";

const now = new Date("2026-12-20T20:30:00Z");
const timezone = "America/New_York";
const input = guideEvents(now, "yonkers").find(e => e.id === "cross-rink:2026-12-20:16")!;
const start = new Date(input.start), end = new Date(input.end!);
const policy: CategoryPolicy = { category: "event_site", minUsefulMinutes: 0, admissionBufferMinutes: 5,
  kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" };

function visit(over: Partial<RequestContext>) {
  const facts: Candidate["facts"] = {};
  const checked = { input, start, end, index: 0, venueId: null, url: input.url!, kinds: input.kinds!.filter(isInterest) };
  for (const f of eventFacts(checked, input.id, true, "local_guide", "test", now)) {
    expect(validateFactValue(f.attribute, f.value)).toBeNull();
    facts[f.attribute] = { value: f.value, confidence: f.confidence, evidenceClass: f.evidenceClass,
      validUntil: null, independentSources: 1, sources: [f.sourceId] };
  }
  expect(facts.age_limit).toBeUndefined();
  const c: Candidate = {
    kind: "occurrence", id: input.id, venueId: "rink", name: input.title, category: "event_site",
    timezone, point: { lat: 40.92689, lon: -73.85303 }, facts, boost: 0, excluded: false, hasLandmarkId: false,
    occurrence: { id: input.id, title: input.title, start, end, status: "scheduled", entryCutoff: null, lateEntry: input.lateEntry! },
  };
  const ctx: RequestContext = { now, origin: { lat: 40.9347, lon: -73.8999 }, timezone,
    mode: "drive", company: "family", budget: 15, windowMinutes: 150, ...over };
  const e = evaluateAll([c], ctx, new Map([[c.category, policy]]))[0]!;
  return { e, item: RecommendationItem.parse(toItem(e, ctx)) };
}

it.each([undefined, 0, 4])("checks the rink height alternative for youngest age %s", youngestAge => {
  const { e, item } = visit(youngestAge === undefined ? {} : { youngestAge });
  expect(e).toMatchObject({ class: "check_first", cta: "check" });
  expect(item.copy.caveat).toContain("42 inches");
  expect(item.caveats).toContainEqual(expect.objectContaining({ code: "ADMISSION_UNCONFIRMED", required: true, text: expect.stringContaining("under 5") }));
});

it("lets a five-year-old qualify without height and checks a younger guest in any party", () => {
  for (const ctx of [{ youngestAge: 5 }, { company: "friends" as const }]) {
    const { e, item } = visit(ctx);
    expect(e.class).toBe("check_first");
    expect(item.caveats.map(note => note.code)).toContain("HOURS_APPROXIMATE");
    expect(item.caveats.map(note => note.code)).not.toContain("ADMISSION_UNCONFIRMED");
  }
  const younger = visit({ company: "friends", youngestAge: 3 });
  expect(younger.e.class).toBe("check_first");
  expect(younger.item.caveats.map(note => note.code)).toEqual(expect.arrayContaining(["HOURS_APPROXIMATE", "ADMISSION_UNCONFIRMED"]));
});
