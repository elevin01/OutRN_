import { describe, expect, it } from "vitest";
import { RecommendationItem } from "@outrn/contracts";
import { fromLocal, validateFactValue } from "@outrn/core";
import { evaluateAll, type Candidate, type CategoryPolicy, type RequestContext } from "@outrn/engine";
import { guideFacts } from "@outrn/ingest";
import { GUIDE } from "../../ingest/src/guide-data.js";
import { toItem } from "../src/map/item.js";

const now = new Date("2026-12-18T18:00:00Z");
const timezone = "America/New_York";

function venue(key: string, asOf = now) {
  const v = GUIDE.find((entry) => entry.key === key)!;
  // Exercise refreshed menus at lunch on the review date if the default fixture predates them.
  if (asOf === now && v.reviewed) {
    const reviewed = fromLocal(v.reviewed, 13 * 60, timezone);
    if (reviewed > now) asOf = reviewed;
  }
  const facts: Candidate["facts"] = {};
  for (const f of guideFacts(v, key, "test", asOf)) {
    facts[f.attribute] = { value: f.value, confidence: f.confidence, evidenceClass: f.evidenceClass,
      validUntil: f.validUntil ?? null, independentSources: 1, sources: [f.sourceId] };
  }
  return { asOf, id: key, venueId: key, kind: "venue", name: v.name, category: v.category, facts, timezone,
    point: { lat: v.lat, lon: v.lon }, boost: 0, excluded: false, hasLandmarkId: false } satisfies Candidate & { asOf: Date };
}

function visit(c: Candidate & { asOf?: Date }, budget: RequestContext["budget"], company: RequestContext["company"] = "date", diets?: RequestContext["diets"]) {
  const ctx: RequestContext = { origin: c.point, now: c.asOf ?? now, timezone, mode: "walk", company, budget, diets, windowMinutes: 150 };
  const policy: CategoryPolicy = { category: c.category, minUsefulMinutes: 60, admissionBufferMinutes: 10,
    kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "food" };
  const e = evaluateAll([c], ctx, new Map([[c.category, policy]]))[0]!;
  const item = RecommendationItem.parse(toItem(e, ctx));
  return { e, item, text: item.copy.sentence };
}

describe("guide ideas under a per-person cap", () => {
  it("steps up Fan’s pickup order only at each posted price", () => {
    const fan = venue("fan_szechuan", new Date("2026-12-30T18:00:00Z"));
    expect(visit(fan, 4.99).e.reasons).not.toContain("OUTING_IDEA");
    expect(visit(fan, 5).text).toContain("from $5");
    expect(visit(fan, 9.94).text).toContain("soup");
    expect(visit(fan, 9.95).text).toContain("scallion pancake");
    expect(visit(fan, 10.94, "friends").text).toContain("$9.95");
    expect(visit(fan, 10.95, "alone").text).toContain("dan dan noodles");
    expect(visit(fan, 10.95, "date").text).toContain("chili-garlic wontons");
  });

  it("offers pool and crêpes to White Plains friends without assuming a table or late orders", () => {
    const pool = venue("hard_luck_white_plains");
    const crepes = venue("t_swirl_white_plains");
    const policies = new Map<string, CategoryPolicy>([
      ["bar", { category: "bar", minUsefulMinutes: 45, admissionBufferMinutes: 5,
        kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "drink" }],
      ["dessert", { category: "dessert", minUsefulMinutes: 25, admissionBufferMinutes: 5,
        kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "food" }],
    ]);
    function outing(c: Candidate, day: number, time = "19:30") {
      const at = new Date(`2026-12-${day}T${time}:00-05:00`);
      const ctx: RequestContext = { origin: { lat: 41.034, lon: -73.764 }, timezone, mode: "drive", company: "friends",
        now: at, windowMinutes: 180, backBy: new Date(+at + 180 * 60_000), budget: 30 };
      const e = evaluateAll([c], ctx, policies)[0]!;
      return e.class === "ineligible" ? null : RecommendationItem.parse(toItem(e, ctx));
    }
    const game = outing(pool, 30);
    expect(game?.status).toBe("check_first");
    expect(game?.copy.sentence).toContain("914-607-2200");
    expect(outing(crepes, 30)?.copy.sentence).toContain("Compare Lychee");
    // 15 minutes to arrive, then 25 minutes to eat. The last 15 minutes of store hours are unconfirmed.
    expect(outing(crepes, 30, "21:05")).not.toBeNull();
    expect(outing(crepes, 30, "21:06")).toBeNull();
    expect(outing(crepes, 30, "21:30")).toBeNull();
    expect(outing(crepes, 26, "21:50")).not.toBeNull();
    expect(outing(crepes, 26, "21:51")).toBeNull();
    expect(outing(crepes, 26, "22:15")).toBeNull();
    expect(outing(pool, 26, "00:15")).toBeNull();
    expect(outing(pool, 27, "00:15")).not.toBeNull();
    for (const day of [24, 25, 31]) {
      expect(outing(pool, day)).toBeNull();
      expect(outing(crepes, day)).toBeNull();
    }
  });

  it("drops an unaffordable order and its time and ranking benefits, without excluding the restaurant", () => {
    const c = venue("ramen_ishida_ludlow");
    const low = visit(c, 4.99);
    expect(low.e.class).toBe("check_first");
    expect(low.e.unresolved).toContain("PRICE_UNKNOWN");
    expect(low.e.reasons).not.toContain("OUTING_IDEA");
    expect(low.e.timing!.minUsefulMinutes).toBe(60);
    expect(JSON.stringify(low.item)).not.toContain("$19");
    const regular = visit(c, 19);
    expect(regular.text).toContain("$19");
    expect(regular.e.timing!.minUsefulMinutes).toBe(35);
    expect(regular.e.scores.appeal).toBeGreaterThan(low.e.scores.appeal);
    expect(visit(c, undefined, "alone").text).toContain("truffle");
  });

  it("gives Bronxville diners a priced choice after Christmas without promising a table or holiday service", () => {
    const meal = (day: number) => venue("dumpling_plus_noodle", new Date(`2026-12-${day}T18:00:00-05:00`));
    for (const day of [26, 27, 28, 29, 30]) {
      const c = meal(day);
      const { item, text } = visit(c, 13.95, "alone");
      expect(text).toContain("roast duck over rice");
      expect(item.actions.phone).toBe("+1 914-779-0902");
      expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
      expect(visit(c, 13.94).text).toContain("pork soup dumplings");
      expect(visit(c, 14.95, "date").text).toContain("$23.90");
      expect(visit(c, 14.95, "alone").text).not.toContain("$23.90");
    }
    for (const day of [24, 25]) {
      const c = meal(day);
      const ctx: RequestContext = { origin: c.point, now: c.asOf, timezone, mode: "walk", windowMinutes: 150 };
      expect(evaluateAll([c], ctx, new Map())[0]?.class).toBe("ineligible");
    }
    expect(meal(31).facts).toEqual({});
  });

  it.each([
    ["ramen_ishida_ludlow", 10, "chāshū rice", "$19"],
    ["ramen_ishida_ludlow", 15, "ramen salad", "$19"],
    ["fan_szechuan", 5.95, "mushroom hot and sour soup", "spring rolls"],
    ["fan_szechuan", 10, "scallion pancake", "dan dan"],
    ["katzs_delicatessen", 10, "frankfurter", "pastrami"],
    ["t_swirl_white_plains", 10, "Mini Banana Chocolate", "Lychee"],
    ["t_swirl_white_plains", 12.49, "Mini Banana Chocolate", "Lychee"],
    ["t_swirl_white_plains", 12.50, "Lychee Romantic", "Matcha"],
    ["dumpling_plus_noodle", 10, "pork soup dumplings", "roast duck"],
    ["dumpling_plus_noodle", 8, "mushroom", "pork soup dumplings"],
    ["gelateria_sorella", 6, "chocolate chip cookie", "Fronnoli"],
    ["nyce_gourmet", 10, "The Bronx", "chicken over rice"],
  ] as const)("keeps %s specific without promising an all-in meal price", (key, budget, alternative, regular) => {
    for (const company of ["date", "alone", "friends"] as const) {
      const { e, item, text } = visit(venue(key), budget, company);
      expect(text).toContain(alternative);
      expect(text).not.toContain(regular);
      expect(item.price).toEqual({ kind: "unknown" });
      expect(e.unresolved).toContain("PRICE_UNKNOWN");
      expect(e.reasons).not.toContain("FITS_BUDGET");
    }
  });

  it.each([
    ["dumpling_plus_noodle", 7.95, 14.95, "roast duck"],
    ["gelateria_sorella", 4, 7, "Fronnoli"],
    ["nyce_gourmet", 7.99, 11.99, "chicken over rice"],
  ] as const)("withholds %s orders below the cheapest checked option", (key, lowest, regular, dish) => {
    const c = venue(key);
    const low = visit(c, lowest - 0.01, "family");
    expect(low.e.reasons).not.toContain("OUTING_IDEA");
    expect(low.e.unresolved).toContain("PRICE_UNKNOWN");
    expect(visit(c, lowest - 0.01).e.reasons).not.toContain("OUTING_IDEA");
    expect(visit(c, lowest).e.reasons).toContain("OUTING_IDEA");
    expect(visit(c, regular).text).toContain(dish);
  });

  it("uses Sorella’s own menu prices and skips the sold-out gingersnap at every tier", () => {
    const shop = venue("gelateria_sorella");
    for (const [cap, name, price] of [
      [4, "rainbow cookie", "$4"], [4.99, "rainbow cookie", "$4"],
      [5, "chocolate chip cookie", "$5"], [6.99, "chocolate chip cookie", "$5"],
      [7, "Fronnoli", "$7"], [undefined, "Fronnoli", "$7"],
    ] as const) {
      const { item, text } = visit(shop, cap);
      expect(text).toContain(name);
      expect(text).toContain(price + " online before tax");
      expect(JSON.stringify(item)).not.toMatch(/gingersnap|\$5\.50|\$8/i);
    }
  });

  it("steps up Katz’s order only when each person can cover the posted menu price", () => {
    const deli = venue("katzs_delicatessen");
    expect(visit(deli, 10.94).text).toContain("frankfurter");
    expect(visit(deli, 10.95).text).toContain("matzo ball soup for $10.95 before tax");
    expect(visit(deli, 18.89).text).not.toContain("knish");
    expect(visit(deli, 18.90, "friends").text).toContain("Compare split pea and matzo ball soup");
    expect(visit(deli, 27.94).text).toContain("$18.90 per person before tax");
    expect(visit(deli, 27.95).text).toContain("pastrami");
  });

  it("offers a solo LES dinner with one line warning for a tight walk home", () => {
    const deli = venue("katzs_delicatessen");
    const ctx: RequestContext = { origin: { lat: 40.719, lon: -73.988 }, timezone, mode: "walk",
      now: new Date("2026-12-30T20:00:00-05:00"), backBy: new Date("2026-12-30T21:30:00-05:00"),
      windowMinutes: 90, company: "alone", budget: 25 };
    const policy: CategoryPolicy = { category: "restaurant", minUsefulMinutes: 60, admissionBufferMinutes: 10,
      kitchenCloseOffsetMinutes: 40, lastEntryDefaultMinutes: null, activityType: "food" };
    const e = evaluateAll([deli], ctx, new Map([[policy.category, policy]]))[0]!;
    const item = RecommendationItem.parse(toItem(e, ctx));
    expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
    expect(e.unresolved).toContain("PRICE_UNKNOWN");
    expect(item.copy.sentence).toContain("Pair matzo ball soup with a square potato knish for $18.90 before tax");
    expect(item.copy.sentence).toContain("Skip it if there’s a line. Wrap up by 9:18pm.");
    expect(item.copy.sentence).not.toMatch(/check the line/i);
  });

  it("does not offer pork just because the restaurant has vegetarian options", () => {
    const c = venue("ramen_ishida_ludlow");
    c.facts.diets = { ...c.facts.name!, value: { vegetarian: "yes" } };
    for (const budget of [10, 19, undefined]) {
      const { e, item } = visit(c, budget, "alone", ["vegetarian"]);
      expect(item.name).toBe("Ramen Ishida");
      expect(e.reasons).not.toContain("OUTING_IDEA");
      expect(JSON.stringify(item)).not.toContain("chāshū");
    }
    expect(visit(c, 10).text).toContain("chāshū");
  });

  it("keeps the exhibition free and personal without the paid booth", () => {
    const gallery = venue("autophoto_orchard", new Date("2027-01-02T13:00:00-05:00"));
    for (const cap of ["free", 0, 10] as const) {
      const { e, text } = visit(gallery, cap);
      expect(e.reasons).toContain("FREE");
      expect(text).toContain("album");
      expect(text).not.toContain("$20");
      expect(visit(gallery, cap, "alone").text).not.toEqual(text);
    }
    expect(visit(gallery, 20).text).toContain("$20");
  });

  it("fits both Orchard Street stops on Wednesday evening and separates free entry from recording", () => {
    const gallery = venue("autophoto_orchard");
    const books = venue("sweet_pickle_books");
    const policies = new Map<string, CategoryPolicy>([
      ["gallery", { category: "gallery", minUsefulMinutes: 40, admissionBufferMinutes: 5,
        kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: 30, activityType: "culture" }],
      ["bookshop", { category: "bookshop", minUsefulMinutes: 30, admissionBufferMinutes: 5,
        kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "browse" }],
    ]);
    function walk(c: Candidate, day: number, budget: number | "free" = 25, time = "20:00", company: "alone" | "date" = "alone") {
      const at = new Date(`2026-12-${day}T${time}:00-05:00`);
      const ctx: RequestContext = { origin: { lat: 40.719, lon: -73.988 }, timezone, mode: "walk", company,
        now: at, windowMinutes: 90, backBy: new Date(+at + 90 * 60_000), budget };
      const e = evaluateAll([c], ctx, policies)[0]!;
      return { e, item: e.class === "ineligible" ? null : RecommendationItem.parse(toItem(e, ctx)) };
    }
    expect(walk(gallery, 30).item?.copy.sentence).toContain("up to two minutes");
    expect(walk(gallery, 30, "free").item?.copy.sentence).toContain("album cover");
    expect(walk(books, 30).item?.copy.sentence).toContain("donations for pickles are Tue–Wed only");
    expect(walk(books, 26).e.reasons).toContain("OUTING_IDEA");
    expect(walk(books, 26).item?.copy.sentence).toContain("handwritten dedication");
    expect(walk(books, 26, 25, "20:00", "date").item?.copy.sentence).toContain("pick a used book for each other");
    expect(walk(books, 26, 25, "20:00", "date").item?.copy.sentence).toContain("donations for pickles are Tue–Wed only");
    expect(walk(books, 27).item).toBeNull();
    expect(walk(gallery, 28).item).toBeNull();
    for (const c of [books, gallery]) {
      for (const day of [24, 25, 31]) expect(walk(c, day, 25, "14:00").item).toBeNull();
    }
  });

  it("fits a free downtown Yonkers walk into confirmed daylight without claiming a sunset closing", () => {
    const park = venue("van_der_donck");
    const policy: CategoryPolicy = { category: "park", minUsefulMinutes: 45, admissionBufferMinutes: 5,
      kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "outdoors" };
    function walk(time: string, company: "alone" | "family" = "alone") {
      const at = new Date("2026-12-30T" + time + ":00-05:00");
      const ctx: RequestContext = { origin: { lat: 40.935, lon: -73.902 }, now: at, timezone, mode: "walk", company,
        budget: "free", windowMinutes: 90, backBy: new Date(+at + 90 * 60_000) };
      const e = evaluateAll([park], ctx, new Map([[park.category, policy]]))[0]!;
      return e.class === "ineligible" ? null : RecommendationItem.parse(toItem(e, ctx));
    }
    const noon = walk("12:00");
    expect(noon).toMatchObject({ status: "ready", price: { kind: "free" } });
    expect(noon?.copy.sentence).toContain("Mill Street");
    expect(walk("12:00", "family")?.copy.sentence).toContain("river displays");
    const late = walk("16:00");
    expect(late?.timing.closesAt).toBeNull();
    expect(late?.timing.finishBy).toMatch(/^2026-12-30T21:[34]/);
    for (const time of ["06:00", "16:30", "18:00"]) expect(walk(time)).toBeNull();
  });

  it("fits a free Riverfront reading break around the library’s holiday closures", () => {
    const library = venue("yonkers_riverfront_library");
    const policy: CategoryPolicy = { category: "library", minUsefulMinutes: 45, admissionBufferMinutes: 5,
      kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "culture" };
    function walk(day: number, time: string, company: RequestContext["company"] = "alone") {
      const at = new Date(`2026-12-${day}T${time}:00-05:00`);
      const ctx: RequestContext = { origin: { lat: 40.935, lon: -73.902 }, timezone, mode: "walk", company,
        now: at, windowMinutes: 90, backBy: new Date(+at + 90 * 60_000), budget: "free" };
      const e = evaluateAll([library], ctx, new Map([[library.category, policy]]))[0]!;
      return e.class === "ineligible" ? null : RecommendationItem.parse(toItem(e, ctx));
    }
    const visit = walk(30, "12:00");
    expect(visit).toMatchObject({ status: "ready", price: { kind: "free" } });
    expect(visit?.copy.sentence).toContain("Palisades");
    expect(walk(26, "09:00")).toBeNull();
    expect(walk(26, "09:15")?.timing.arriveAt).toBe("2026-12-26T15:00:00.000Z");
    expect(walk(26, "10:00", "family")?.copy.sentence).toContain("With kids");
    expect(walk(30, "18:30", "date")?.copy.sentence).toContain("first page");
    const christmasEve = walk(24, "09:15");
    expect(christmasEve?.timing.arriveAt).toBe("2026-12-24T15:00:00.000Z");
    expect(christmasEve?.timing.closesAt).toBe("2026-12-24T17:00:00.000Z");
    expect(walk(24, "11:30")).toBeNull();
    expect(walk(24, "12:05")).toBeNull();
    expect(walk(31, "09:15")?.timing.arriveAt).toBe("2026-12-31T15:00:00.000Z");
    expect(walk(31, "16:00")?.timing.closesAt).toBe("2026-12-31T22:00:00.000Z");
    expect(walk(31, "16:45")).toBeNull();
    expect(walk(25, "12:00")).toBeNull();
    expect(walk(27, "10:00")).toBeNull();
  });

  it("leaves time to paint at MADE without promising a table, a fixed price or a posted last entry", () => {
    const studio = venue("made_art_studio_mamaroneck", new Date("2026-12-21T18:00:00Z"));
    const policy: CategoryPolicy = { category: "activity", minUsefulMinutes: 60, admissionBufferMinutes: 10,
      kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" };
    function walk(day: number, time: string, company: "date" | "family" = "date", budget = 40) {
      const ctx: RequestContext = { origin: studio.point, now: new Date(`2026-12-${day}T${time}:00-05:00`),
        timezone, mode: "walk", company, budget, windowMinutes: 120 };
      const e = evaluateAll([studio], ctx, new Map([[studio.category, policy]]))[0]!;
      return e.class === "ineligible" ? null : RecommendationItem.parse(toItem(e, ctx));
    }
    expect(studio.facts.phone?.value).toEqual({ value: "+1 914-341-1922" });
    expect(studio.facts.admission_status).toBeUndefined();
    expect(studio.facts.last_entry_offset).toBeUndefined();
    for (const day of [26, 27, 29, 30]) {
      const item = walk(day, "16:20");
      expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" },
        timing: { arriveAt: `2026-12-${day}T21:30:00.000Z`, visit: { typicalMinutes: 90, isEstimate: true } } });
      expect(item?.copy.sentence).toContain("Reserve");
      expect(walk(day, "16:21")).toBeNull();
    }
    expect(walk(27, "13:30", "family")?.copy.sentence).toContain("nonpainters");
    const capped = walk(27, "13:30", "family", 25);
    expect(capped?.copy.sentence).toContain("Call for prices");
    expect(capped?.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
    for (const day of [24, 25, 28, 31]) expect(walk(day, "13:30")).toBeNull();
  });

  it("fits a family walk into PLAY’s own hours even when the mall is open longer", () => {
    const play = venue("play_at_the_westchester");
    const policy: CategoryPolicy = { category: "activity", minUsefulMinutes: 60, admissionBufferMinutes: 10,
      kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" };
    function walk(start: string, family = true) {
      const at = new Date("2026-12-" + start + ":00-05:00");
      const ctx: RequestContext = { origin: { lat: 41.032, lon: -73.760 }, now: at, timezone, mode: "walk",
        company: family ? "family" : "alone", ...(family && { youngestAge: 4 }),
        budget: "free", windowMinutes: 60, backBy: new Date(+at + 3_600_000) };
      const e = evaluateAll([play], ctx, new Map([[play.category, policy]]))[0]!;
      return e.class === "ineligible" ? null : RecommendationItem.parse(toItem(e, ctx));
    }
    for (const time of ["19T09:00", "20T10:15", "20T18:10", "21T20:10"]) expect(walk(time), time).toBeNull();
    const visit = walk("20T13:00");
    expect(visit).toMatchObject({ status: "ready", price: { kind: "free" }, timing: { closesAt: null } });
    expect(visit?.copy.sentence).toContain("Savor Food Hall, level 4");
    expect(walk("20T17:15")?.timing.finishBy).toBe("2026-12-20T23:00:00.000Z");
    expect(walk("20T13:00", false)).toBeNull();
    for (const time of ["22T09:00", "22T10:00"]) {
      expect(walk(time)).toMatchObject({
        status: "ready", timing: { closesAt: "2026-12-23T02:00:00.000Z" },
      });
    }
    expect(walk("22T20:10")).toMatchObject({
      status: "ready", timing: { closesAt: "2026-12-23T02:00:00.000Z", usefulMinutes: 38 },
    });
    expect(walk("22T21:00")).toBeNull();
    expect(walk("23T09:00")).toMatchObject({ status: "ready", timing: { closesAt: "2026-12-24T02:00:00.000Z" } });
    expect(walk("23T20:10")).toMatchObject({ status: "ready", timing: { closesAt: "2026-12-24T02:00:00.000Z" } });
    expect(walk("24T13:00")).toBeNull();
    expect(walk("25T13:00")).toBeNull();
    expect(walk("27T11:05")).toBeNull();
    for (const time of ["26T13:00", "27T13:00", "30T13:00"]) {
      expect(walk(time), time).toMatchObject({ status: "ready", price: { kind: "free" } });
    }
    expect(walk("27T13:00", false)).toBeNull();
    expect(walk("31T13:00")).toBeNull();
  });

  it("offers a short Ridge Hill family stop without claiming free admission or holiday access", () => {
    const plaza = venue("ridge_hill_park_plaza");
    const park: CategoryPolicy = { category: "park", minUsefulMinutes: 45, admissionBufferMinutes: 5,
      kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "outdoors" };
    function walk(start: string, budget: number | "free" = 20) {
      const at = new Date("2026-12-" + start + ":00-05:00");
      const ctx: RequestContext = { origin: { lat: 40.967, lon: -73.857 }, now: at, timezone, mode: "walk",
        company: "family", youngestAge: 6, budget, windowMinutes: 60, backBy: new Date(+at + 3_600_000) };
      const e = evaluateAll([plaza], ctx, new Map([[park.category, park]]))[0]!;
      return { e, item: e.class === "ineligible" ? null : RecommendationItem.parse(toItem(e, ctx)) };
    }
    for (const start of ["19T12:30", "30T12:30"]) {
      const { e, item } = walk(start);
      expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
      expect(e.unresolved).toEqual(expect.arrayContaining(["PRICE_UNKNOWN", "ADMISSION_UNKNOWN"]));
      expect(item?.copy.sentence).toContain("I Spy");
      expect(walk(start, "free").e.excludedBy).toBe("NOT_FREE");
    }
    for (const start of ["19T18:00", "24T12:30", "25T12:30", "31T12:30"]) expect(walk(start).item).toBeNull();
  });

  it("uses the day-of ticket rate for an immediate family visit", () => {
    const c = venue("legoland_discovery_center_westchester");
    const request: RequestContext = { origin: c.point, now, timezone, mode: "walk", company: "family",
      youngestAge: 7, budget: 25, windowMinutes: 180 };
    const policies = new Map<string, CategoryPolicy>();
    expect(evaluateAll([c], request, policies)[0]?.excludedBy).toBe("OVER_BUDGET");
    const exact = evaluateAll([c], { ...request, budget: 27.99 }, policies)[0]!;
    expect(exact.class).toBe("check_first");
    expect(exact.unresolved).toContain("ADMISSION_UNCONFIRMED");
    expect(exact.price.text).toBe("$27.99");
  });

  it("rejects invalid thresholds and suppresses even the alternative when it costs too much", () => {
    expect(validateFactValue("outing_tip", { text: "Dish", budget: { perPerson: -1 } })).toBeTruthy();
    expect(visit(venue("katzs_delicatessen"), 5.94).e.reasons).not.toContain("OUTING_IDEA");
    expect(visit(venue("katzs_delicatessen"), 5.95).text).toContain("frankfurter");
  });

  it("offers a late Yonkers dessert with a call for last orders, never a price or holiday promise", () => {
    const shop = venue("chocolate_house_yonkers");
    const policy: CategoryPolicy = { category: "dessert", minUsefulMinutes: 25, admissionBufferMinutes: 5,
      kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "food" };
    const drive = (at: string, company: RequestContext["company"] = "family", budget: RequestContext["budget"] = 30) => {
      const now = new Date(`2026-12-${at}:00-05:00`);
      const ctx: RequestContext = { origin: { lat: 40.9347, lon: -73.8999 }, now, timezone, company, budget,
        mode: "drive", windowMinutes: 180, backBy: new Date(+now + 180 * 60_000) };
      const e = evaluateAll([shop], ctx, new Map([[shop.category, policy]]))[0]!;
      return e.class === "ineligible" ? null : RecommendationItem.parse(toItem(e, ctx));
    };
    for (const [company, idea] of [["family", "strawberry banana"], ["date", "kunafa"], ["friends", "white chocolate"]] as const) {
      const item = drive("30T22:45", company);
      expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" },
        timing: { closesAt: "2026-12-31T05:00:00.000Z" },
        caveats: expect.arrayContaining([expect.objectContaining({ code: "PRICE_UNKNOWN", required: true })]) });
      expect(item?.copy.sentence).toContain(idea);
      expect(item?.copy.sentence).toContain("914-202-9558");
    }
    expect(drive("30T22:45", "family", "free")).toBeNull();
    expect(drive("26T23:30")?.timing.closesAt).toBe("2026-12-27T06:00:00.000Z");
    for (const at of ["24T19:30", "25T19:30", "26T00:05", "30T23:30", "31T19:30"]) expect(drive(at), at).toBeNull();
  });

  it("offers a downtown Yonkers pub lead without promising a set, admission or price", () => {
    const pub = venue("francey_bradys");
    const policy: CategoryPolicy = { category: "bar", minUsefulMinutes: 45, admissionBufferMinutes: 5,
      kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "drink" };
    function walk(day: number, company: RequestContext["company"], budget: number | "free" = 25, time = "19:15") {
      const at = new Date(`2026-12-${day}T${time}:00-05:00`);
      const ctx: RequestContext = { origin: { lat: 40.935, lon: -73.902 }, timezone, mode: "walk",
        company, budget, now: at, windowMinutes: 180, backBy: new Date(+at + 180 * 60_000) };
      return { ctx, e: evaluateAll([pub], ctx, new Map([[pub.category, policy]]))[0]! };
    }
    const { e, ctx } = walk(26, "date");
    const item = RecommendationItem.parse(toItem(e, ctx));
    expect(item).toMatchObject({ status: "check_first", price: { kind: "unknown" } });
    expect(e.unresolved).toEqual(expect.arrayContaining(["ADMISSION_UNKNOWN", "PRICE_UNKNOWN"]));
    expect(item.copy.sentence).toContain("Share a table at 72 Main");
    for (const visit of [walk(26, "date", 25, "11:55"), walk(30, "friends", 25, "00:10")]) {
      expect(toItem(visit.e, visit.ctx).copy.sentence).toContain("whether Wed karaoke or Thu–Sat DJs overlap your visit");
    }
    expect(item.copy.sentence).toContain("914-226-8644");
    expect(item.plan.some(step => step.kind === "event_starts")).toBe(false);
    for (const day of [18, 19, 23, 30]) expect(walk(day, "friends").e.reasons).toContain("OUTING_IDEA");
    for (const day of [24, 25]) expect(walk(day, "friends").e.class).toBe("ineligible");
    expect(walk(27, "alone").e.reasons).not.toContain("OUTING_IDEA");
    expect(walk(26, "family").e.reasons).not.toContain("OUTING_IDEA");
    expect(walk(26, "date", "free").e.excludedBy).toBe("NOT_FREE");
  });
});

describe("ICP Thursday admission", () => {
  const policy: CategoryPolicy = { category: "museum", minUsefulMinutes: 80, admissionBufferMinutes: 10,
    kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: 60, activityType: "culture" };
  function visitAt(at: string, budget: number, c: Candidate = venue("icp_ludlow")) {
    const ctx: RequestContext = { origin: c.point, now: new Date(at + ":00-05:00"), timezone, mode: "walk", budget, windowMinutes: 150 };
    const e = evaluateAll([c], ctx, new Map([[policy.category, policy]]))[0]!;
    return { e, ctx };
  }

  it("uses the price at arrival on both the card and budget gate, keeping ticket uncertainty", () => {
    const c = venue("icp_ludlow");
    const { e, ctx } = visitAt("2027-01-07T16:50", 5, c);
    expect(e.timing!.arrival).toEqual(new Date("2027-01-07T17:00:00-05:00"));
    expect(e.class).toBe("check_first");
    expect(e.unresolved).toContain("ADMISSION_UNCONFIRMED");
    expect(RecommendationItem.parse(toItem(e, ctx)).price).toMatchObject({ minCents: 500, maxCents: 500, per: "person" });
    expect(visitAt("2027-01-07T17:00", 4.99, c).e.excludedBy).toBe("OVER_BUDGET");
    expect(visitAt("2027-01-07T16:49", 5, c).e.excludedBy).toBe("OVER_BUDGET");
    expect(visitAt("2027-01-06T17:00", 5, c).e.excludedBy).toBe("OVER_BUDGET");
    expect(c.facts.price!.value).toMatchObject({ min: 18 });
  });

  it("does not rely on a discount that expires before the latest entry", () => {
    const c = venue("icp_ludlow");
    c.facts.price!.validUntil = new Date("2027-01-07T18:00:00-05:00");
    expect(visitAt("2027-01-07T17:00", 5, c).e.excludedBy).toBe("OVER_BUDGET");
    const short = venue("icp_ludlow");
    short.facts.price!.value = { currency: "USD", basis: "per_person", min: 18,
      reducedAdmission: { amount: 5, window: { weekday: 4, startMin: 1020, endMin: 1080 } } };
    expect(visitAt("2027-01-07T17:00", 5, short).e.excludedBy).toBe("OVER_BUDGET");
  });

  it("never substitutes a discount for permission to enter after last ticket or on a holiday", () => {
    expect(visitAt("2027-01-07T19:21", 5).e.excludedBy).toBe("LAST_ENTRY_PASSED");
    for (const date of ["2026-12-24", "2026-12-31"]) {
      expect(visitAt(date + "T14:15", 18).e.timing?.latestArrival).toEqual(new Date(date + "T14:30:00-05:00"));
      expect(visitAt(date + "T14:21", 18).e.excludedBy).toBe("LAST_ENTRY_PASSED");
      expect(visitAt(date + "T17:00", 5).e.class).toBe("ineligible");
    }
    const c = venue("icp_ludlow");
    c.facts.price!.conflict = true;
    expect(visitAt("2027-01-07T17:20", 5, c).e.reasons).not.toContain("FITS_BUDGET");
  });
});

describe("a one-hour private simulator booking in White Plains", () => {
  const at = new Date("2026-12-26T19:05:00-05:00");
  const policy: CategoryPolicy = { category: "activity", minUsefulMinutes: 60, admissionBufferMinutes: 10,
    kitchenCloseOffsetMinutes: null, lastEntryDefaultMinutes: null, activityType: "entertainment" };
  function play(company: RequestContext["company"], budget: RequestContext["budget"], c = venue("white_plains_golfcave")) {
    const ctx: RequestContext = { origin: { lat: 41.034, lon: -73.764 }, timezone, now: at, mode: "drive",
      company, budget, windowMinutes: 150, backBy: new Date(+at + 150 * 60_000) };
    const e = evaluateAll([c], ctx, new Map([[c.category, policy]]))[0]!;
    return { e, item: e.class === "ineligible" ? null : RecommendationItem.parse(toItem(e, ctx)) };
  }

  it("checks the full room rate solo or half each for two, without promising a reservation", () => {
    for (const [company, cost] of [["alone", 75], ["date", 37.50]] as const) {
      expect(play(company, 25).e.excludedBy).toBe("OVER_BUDGET");
      expect(play(company, cost - 0.01).e.excludedBy).toBe("OVER_BUDGET");
      const { item, e } = play(company, cost);
      expect(item?.price).toMatchObject({ per: "person", minCents: cost * 100, maxCents: cost * 100 });
      expect(item?.status).toBe("check_first");
      if (company === "date") expect(item?.copy.sentence.match(/\$75 for two/g)).toHaveLength(1);
      expect(e.unresolved).toContain("ADMISSION_UNCONFIRMED");
    }
    expect(play("date", "free").e.excludedBy).toBe("NOT_FREE");
  });

  it("does not guess the group size or use a disputed, short-lived or wrong-duration rate", () => {
    const conflict = venue("white_plains_golfcave");
    conflict.facts.price!.conflict = true;
    const expires = venue("white_plains_golfcave");
    expires.facts.price!.validUntil = new Date(+at + 90 * 60_000);
    const longer = venue("white_plains_golfcave");
    longer.facts.min_useful_minutes!.value = { minutes: 75 };
    for (const { e, item } of [play("friends", 25), play("family", 25), play(undefined, 25),
      play("date", 40, conflict), play("date", 40, expires), play("date", 40, longer)]) {
      expect(item?.price).toMatchObject({ minCents: null, maxCents: null });
      expect(item?.copy.sentence).not.toContain("$75");
      expect(e.unresolved).toContain("PRICE_UNKNOWN");
      expect(e.reasons).not.toContain("FITS_BUDGET");
    }
  });
});
