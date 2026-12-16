import { describe, expect, it } from "vitest";
import { fromLocal } from "@outrn/core";
import { explain, reasonNotes } from "./explain.js";
import { evaluateAll } from "./recommend.js";
import type { Candidate, FactView, RequestContext } from "./types.js";

const timezone = "America/New_York";
const at = (hour: number, minute = 0) => fromLocal("2026-12-18", hour * 60 + minute, timezone);
const published = (value: unknown): FactView => ({
  value, evidenceClass: "published", confidence: 0.8, validUntil: null, independentSources: 1,
});

function outing(category: Candidate["category"], facts: Candidate["facts"] = {}, over: Partial<RequestContext> = {}) {
  const c: Candidate = {
    kind: "venue", id: "v", venueId: "v", name: "Example", category, timezone,
    point: { lat: 40.7195, lon: -73.987 }, excluded: false, boost: 0, hasLandmarkId: false,
    facts: {
      opening_hours: published({ osm: "Mo-Su 10:00-23:00" }),
      admission: published({ requirement: "walk_in" }),
      outing_tip: published({ text: "Play together.", solo: "Try for a personal best." }),
      ...facts,
    },
  };
  const ctx: RequestContext = {
    now: at(18, 45), windowMinutes: 180, origin: { lat: 40.7185, lon: -73.988 },
    mode: "walk", timezone, ...over,
  };
  const e = evaluateAll([c], ctx, new Map())[0]!;
  const idea = reasonNotes(e, timezone, ctx.company).find((r) => r.code === "OUTING_IDEA")!.text;
  return { e, idea, sentence: explain(e, timezone, [], ctx.company).sentence };
}

describe("walk-in timing advice", () => {
  it("keeps the solo tip and rounds down after allowing for the visit and walk back", () => {
    const { e, idea } = outing("bar", {
      subtype: published({ value: "bowling_bar" }), min_useful_minutes: published({ minutes: 30 }),
    }, { company: "alone", backBy: at(20, 15) });
    expect(e.timing!.latestFinish).toEqual(at(20, 7));
    expect(idea).toBe("Try for a personal best. Aim to get a lane by 7:35pm.");
  });

  it("uses the earlier kitchen cutoff and keeps the queue caveat without counting the wait twice", () => {
    const { e, idea, sentence } = outing("restaurant", {
      kitchen_hours: published({ osm: "Mo-Su 11:00-19:23" }),
      outing_tip: published({ text: "Try the dumplings." }),
    });
    expect(e.timing!.latestArrival).toEqual(at(19, 8));
    expect(e.unresolved).toContain("WAIT_MAY_NOT_FIT");
    expect(idea).toBe("Try the dumplings. Skip it if you can’t order by 7:05pm.");
    expect(sentence).not.toContain("plenty of time");
  });

  it("respects an earlier age cutoff and computes overnight starts in local time", () => {
    const lane = {
      opening_hours: published({ osm: "Mo-Su 12:00-03:00" }),
      subtype: published({ value: "bowling_bar" }), min_useful_minutes: published({ minutes: 30 }),
      entry_rules: published({ adultsFromHour: 19 }),
    };
    expect(outing("bar", lane, { now: at(18), youngestAge: 20 }).idea).toContain("get a lane by 6:30pm");
    expect(outing("bar", lane, { now: at(23, 30), backBy: at(25) }).idea).toContain("get a lane by 12:20am");
  });

  it("leaves the whole visit before closing and respects a stricter last entry", () => {
    const { idea } = outing("activity", {
      opening_hours: published({ osm: "Mo-Su 10:00-20:30" }),
      last_entry_offset: published({ minutes: 90 }),
    });
    expect(idea).toContain("get in by 7pm");
  });

  it("uses a normal visit for the cutoff and gives a finish time if there's no room for a line", () => {
    const { idea, sentence } = outing("activity", {}, { endAt: at(20, 8) });
    expect(idea).toContain("Skip it if there’s a line. Wrap up by 8:08pm.");
    expect(sentence).not.toContain("plenty of time");
    expect(outing("activity", { opening_hours: published({ osm: "Mo-Su 10:00-20:28" }) }).idea)
      .toContain("Aim to start by 7:10pm.");
  });

  it("doesn't add a second start window or speculate about admission, parks or long visits", () => {
    const booked = outing("activity", {
      min_useful_minutes: published({ minutes: 60 }),
      admission: published({ requirement: "reservation_available" }),
    }, { endAt: at(20, 8) });
    expect(booked.idea).toBe("Play together. Check for a start between 6:53pm and 7:08pm.");
    expect(outing("activity", { admission: published({ requirement: "unknown" }) }, { endAt: at(20, 8) }).idea).toBe("Play together.");
    expect(outing("park", {}, { endAt: at(20, 8) }).idea).toBe("Play together.");
    expect(outing("activity").idea).toBe("Play together.");
  });
});
