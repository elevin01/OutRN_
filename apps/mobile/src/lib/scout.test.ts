import type { RecommendationItem, RecommendationRequest } from "@outrn/contracts";
import { scenarios } from "@outrn/contracts/fixtures";
import { describe, expect, it } from "vitest";
import { ideasForCard, scoutIdeas } from "./scout";
import { EMPTY_TASTE, learn, setPick } from "./taste";

const afternoon = scenarios.find((s) => s.id === "afternoon")!.pages[0]!;
const park = afternoon.items.find((i) => i.category.id === "park")!;
const gallery = afternoon.items.find((i) => i.category.id === "gallery")!;
const event = scenarios
  .find((s) => s.id === "events")!
  .pages[0]!.items.find((i) => i.kind === "event")!;
const bakery = { id: "rose", name: "Rose Bakery", category: "dessert" };
const empty = { taste: EMPTY_TASTE, saved: [] };
const request: RecommendationRequest = { areaId: "les", windowMinutes: 90 };
const date = { ...request, company: "date" };
const reader = { ...empty, taste: setPick(EMPTY_TASTE, "books", "like") };

describe("Scout ideas", () => {
  it("never suggests ordering a drink to a family or a party with anyone under 21", () => {
    const bar = {
      ...park,
      category: { id: "bar", label: "Bar" },
      subtype: { id: "cocktail_bar", label: "Cocktail bar" },
      interests: ["drinks"],
      caveats: [],
      reasons: [],
    } as typeof park;
    const drink = /house pick|seats at the bar/;
    for (const query of [
      { ...request, company: "family" },
      { ...request, company: "family", youngestAge: 8 },
      { ...request, company: "friends", youngestAge: 17 },
      { ...request, company: "date", youngestAge: 19 },
    ]) {
      expect(scoutIdeas(bar, { ...empty, query }).join(" "), JSON.stringify(query)).not.toMatch(drink);
    }
    expect(scoutIdeas(bar, { ...empty, query: { ...request, company: "alone" } })[0]).toMatch(/house pick/);
    expect(scoutIdeas(bar, { ...empty, query: date })[0]).toMatch(/seats at the bar/);
  });

  it("avoids leading with the same idea across similar cards without reshuffling on return", () => {
    const items = ["A", "B", "C"].map((id) => ({ ...gallery, id, name: "Gallery " + id }));
    const page = { ...afternoon, items };
    const first = items.map((item) => ideasForCard(item, page, reader)[0]);
    expect(new Set(first).size).toBe(3);
    for (const [index, item] of items.entries()) {
      const ideas = ideasForCard(item, page, reader);
      expect(ideas[0]).toBe(first[index]);
      expect(new Set(ideas)).toEqual(new Set(scoutIdeas(item, { ...reader, query: page.request })));
    }
  });

  it("changes the plan for the same park with the person's tastes and actual company", () => {
    const sweets = { saved: [bakery], query: date, taste: setPick(EMPTY_TASTE, "cafes", "like") };
    const photo = { ...empty, taste: learn(EMPTY_TASTE, ["art"], "go") };
    expect(scoutIdeas(park, sweets)[0]).toMatch(/Rose Bakery.*picnic for two/);
    expect(scoutIdeas(park, { ...reader, query: date })[0]).toMatch(/Swap first pages/);
    expect(scoutIdeas(park, { ...reader, query: { ...request, company: "alone" } })[0]).toMatch(
      /a chapter/,
    );
    expect(scoutIdeas(park, { ...photo, query: { ...request, company: "friends" } })[0]).toMatch(
      /photos of a tree/,
    );
    expect(scoutIdeas(park, { ...photo, query: date })[0]).toMatch(/portrait/);
  });

  it("adapts the same person's interest to the actual activity and destination", () => {
    const cafe = { ...park, category: { id: "cafe", label: "Café" }, interests: ["cafes"] };
    const beach = {
      ...park,
      reasons: [{ code: "DESTINATION", required: false, text: "Beach", params: { kind: "beach" } }],
    };
    expect(scoutIdeas(cafe, reader)[0]).toContain("over coffee");
    expect(scoutIdeas(gallery, reader)[0]).toContain("opening line");
    expect(scoutIdeas(beach, reader)[0]).toContain("by the water");
    expect(scoutIdeas(park, reader)[0]).toContain(park.name);
  });

  it("gives street art and light displays their own prompts without changing scenic overlooks", () => {
    const view = {
      ...park,
      category: { id: "viewpoint", label: "Viewpoint" },
      subtype: null,
      reasons: [],
      interests: ["outdoors"],
    };
    const art = { ...view, subtype: { id: "public_art", label: "Public art" }, interests: ["art", "outdoors"] };
    const lights = { ...view, subtype: { id: "holiday_lights", label: "Holiday lights" } };
    const family = { ...empty, query: { ...request, company: "family" } };
    expect(scoutIdeas(art, family)[0]).toContain("youngest");
    expect(scoutIdeas(art, { ...empty, query: date })[0]).toContain("each other");
    expect(scoutIdeas(art, reader)[0]).toContain("book");
    expect(scoutIdeas(lights, family)[0]).toContain("lights");
    const skip = { ...empty, taste: setPick(EMPTY_TASTE, "books", "skip"), saved: [bakery] };
    expect(scoutIdeas(art, skip).join(" ")).not.toContain("book");
    for (const item of [art, lights]) {
      const prompts = scoutIdeas(item, { ...reader, saved: [bakery] });
      expect(prompts.length).toBeGreaterThan(1);
      expect(prompts.join(" ")).not.toMatch(/horizon|picnic|pinecone|nature bingo/i);
    }
    expect(scoutIdeas(view, empty).join(" ")).toContain("horizon");
    const concert = { ...event, category: view.category, subtype: art.subtype, interests: ["live_music"] };
    expect(scoutIdeas(concert, empty)).toEqual(scoutIdeas({ ...concert, subtype: null }, empty));
  });

  it("honors skips over mood and saves, and reflects a learned change immediately", () => {
    const query = { ...request, mood: "food" };
    expect(scoutIdeas(park, { ...empty, query })[0]).toContain("dessert");
    const taste = learn(EMPTY_TASTE, ["cafes"], "not_for_me");
    const ideas = scoutIdeas(park, { query, taste, saved: [bakery] });
    expect(ideas.join(" ")).not.toMatch(/Rose Bakery|dessert|picnic/);
    expect(scoutIdeas(park, { ...empty, taste: learn(taste, ["books"], "save") })[0]).toContain(
      "book",
    );
  });

  it("never suggests a picnic or a long read in a short window or bad weather", () => {
    const context = { ...reader, saved: [bakery] };
    const short = { ...park, timing: { ...park.timing, usefulMinutes: 8 } };
    const wet = {
      ...park,
      caveats: [{ code: "RAIN_LIKELY", required: true, text: "Rain likely", params: {} }],
    };
    for (const item of [short, wet])
      expect(scoutIdeas(item, context).join(" ")).not.toMatch(/picnic|chapter|dessert|Rose Bakery/);
  });

  it("uses a save only as an optional reference, never as a required stop", () => {
    expect(scoutIdeas(park, { ...empty, saved: [bakery] })[0]).toContain(
      "Got a treat from Rose Bakery?",
    );
    for (const query of [
      { ...request, diets: ["vegan"] },
      { ...request, budget: { kind: "free" as const } },
    ])
      expect(scoutIdeas(park, { ...empty, saved: [bakery], query }).join(" ")).not.toContain(
        "Rose Bakery",
      );
    expect(
      scoutIdeas(park, { ...empty, saved: [{ ...bakery, id: park.placeId }] }).join(" "),
    ).not.toContain("Rose Bakery");
  });

  it("follows the event over its venue, and distinguishes kinds of the same activity", () => {
    const jazz = { ...event, category: park.category, interests: ["live_music", "outdoors"] };
    expect(scoutIdeas(jazz, empty)[0]).toContain("playlist");
    expect(scoutIdeas(jazz, empty).join(" ")).not.toMatch(/tree|picnic/);
    const activity = (id: string): RecommendationItem => ({
      ...park,
      category: { id: "activity", label: "Activity" },
      subtype: { id, label: id },
      interests: ["games"],
    });
    expect(scoutIdeas(activity("miniature_golf"), empty)[0]).toContain("hole");
    expect(scoutIdeas(activity("karaoke_box"), empty)[0]).toContain("song");
    expect(scoutIdeas(activity("unknown"), reader)[0]).toContain(park.name);
    expect(scoutIdeas({ ...activity("unknown"), name: "" }, empty)).toEqual([]);
  });

  it("uses the user's other interests as well as their favorite", () => {
    const photographer = { ...reader, taste: learn(reader.taste, ["art"], "go") };
    expect(scoutIdeas(park, reader)[0]).toContain("chapter");
    expect(scoutIdeas(park, photographer)[0]).toContain("photo");
    expect(scoutIdeas(park, photographer)[0]).toContain("book");
  });

  it("distinguishes two actual bars for the same person, and two people at one bar", () => {
    const [first, next] = scenarios.find((s) => s.id === "bars")!.pages[0]!.items;
    const atOne = scoutIdeas(first!, reader)[0];
    const atTwo = scoutIdeas(next!, reader)[0];
    expect(atOne).toContain(first!.placeName);
    expect(atTwo).toContain(next!.placeName);
    expect(atOne).not.toBe(atTwo);
    expect(scoutIdeas(first!, { ...empty, saved: [bakery] })[0]).toContain("snack");
  });

  it("makes different plans for two creative activities with the same category and interests", () => {
    const studio = {
      ...gallery,
      category: { id: "activity", label: "Activity" },
      interests: ["art", "games"],
    };
    const pottery = { ...studio, subtype: { id: "pottery_painting", label: "Pottery painting" } };
    const candles = { ...studio, subtype: { id: "candle_making", label: "Candle making" } };
    expect(scoutIdeas(pottery, reader)[0]).toMatch(/book cover.*pottery/);
    expect(scoutIdeas(candles, reader)[0]).toMatch(/candle.*book/);
    const pastryFan = { ...empty, saved: [bakery] };
    expect(scoutIdeas(pottery, pastryFan)[0]).toMatch(/pottery.*dessert/);
    const workshop = { ...event, name: "Pottery Workshop", category: { id: "bar", label: "Bar" } };
    expect(scoutIdeas(workshop, reader)[0]).toMatch(/book cover.*pottery/);
  });

  it("respects the requested cuisine and avoids dine-in ideas for takeout", () => {
    const food = {
      ...park,
      category: { id: "restaurant", label: "Restaurant" },
      interests: ["food"],
      cuisines: [
        { id: "thai", label: "Thai" },
        { id: "pizza", label: "Pizza" },
      ],
      features: [{ id: "outdoor_seating", label: "Outdoor seating" }],
    };
    const query = { ...request, cuisines: ["pizza"] };
    expect(scoutIdeas(food, { ...empty, query })[0]).toContain("Pizza");
    expect(scoutIdeas(food, { ...empty, query }).join(" ")).toContain("outside");
    const takeout = scoutIdeas(food, { ...empty, query: { ...query, visitStyle: "takeout" } });
    expect(takeout.join(" ")).not.toContain("outside");
    expect(takeout.join(" ")).toContain("takeout");
  });

  it("keeps editorial ideas intact and deduplicates them", () => {
    const [first] = scoutIdeas(park, empty);
    const editorial = (text: string) => ({
      ...park,
      reasons: [{ code: "OUTING_IDEA", required: false, text, params: {} }],
    });
    expect(scoutIdeas(editorial(first!), empty).filter((s) => s === first)).toHaveLength(1);
    const withTip = editorial("OutRN idea · Find the old elm.");
    expect(scoutIdeas(withTip, empty)).toContain("Find the old elm.");
    expect(scoutIdeas(withTip, reader)[0]).toContain("chapter");
    expect(scoutIdeas(editorial("A".repeat(100)), empty)).toEqual(scoutIdeas(park, empty));
  });

  it("uses the available time and potential lane wait without promising a booking", () => {
    const bowling: RecommendationItem = {
      ...park,
      category: { id: "bowling", label: "Bowling" },
      subtype: null,
      interests: ["games"],
      reasons: [],
      caveats: [],
      timing: {
        ...park.timing,
        usefulMinutes: 152,
        visit: { ...park.timing.visit, typicalMinutes: 60 },
      },
      conditions: [{
        kind: "wait", level: "long", minutes: { min: 20, max: 45 },
        basis: "typical", isEstimate: true, reportedAt: null, text: "Usually 20–45 min",
      }],
    };
    expect(scoutIdeas(bowling, empty)[0]).toMatch(/If you wait 45 min.*1h 45m.*1h of bowling/);
    const tight = { ...bowling, timing: { ...bowling.timing, usefulMinutes: 95 } };
    expect(scoutIdeas(tight, empty)[0]).toContain("Check lanes first");
    const noEstimate = { ...bowling, conditions: [] };
    expect(scoutIdeas(noEstimate, { ...empty, query: date })[0]).toContain("spares");
    expect(scoutIdeas(noEstimate, empty).join(" ")).not.toContain("45 min");
    expect(scoutIdeas(bowling, { ...empty, taste: setPick(EMPTY_TASTE, "games", "skip") })).toEqual([]);
  });

  it("only suggests darts with a venue tip and adapts the pool game to the party", () => {
    const pool = {
      ...park,
      category: { id: "bar", label: "Bar" },
      subtype: { id: "billiards", label: "Billiards" },
      interests: ["games", "drinks"],
      reasons: [],
    };
    expect(scoutIdeas(pool, { ...empty, query: date })[0]).toContain("call-pocket");
    expect(scoutIdeas(pool, { ...empty, query: { ...request, company: "alone" } })[0]).toContain("joining");
    expect(scoutIdeas(pool, empty).join(" ")).not.toContain("dartboard");
    const text = "Play a race to three, then switch to darts. Call first to check table rates, waits and door rules.";
    const withDarts = { ...pool, reasons: [{ code: "OUTING_IDEA", required: false, text, params: {} }] };
    expect(scoutIdeas(withDarts, empty)[0]).toContain("dartboard");
    expect(scoutIdeas({ ...event, subtype: pool.subtype, reasons: withDarts.reasons }, empty).join(" ")).not.toContain("dartboard");
  });

  it("uses delivery quotes as a reason to check counter prices, respecting timing and diets", () => {
    const text = "Ask for chicken over rice ($11.99 on Uber Eats before tax). Call to check the grill and counter price.";
    const deli = {
      ...park,
      category: { id: "restaurant", label: "Restaurant" },
      subtype: { id: "counter_service", label: "Counter service" },
      interests: ["food"],
      timing: { ...park.timing, usefulMinutes: 90 },
      cuisines: [],
      features: [],
      reasons: [{ code: "OUTING_IDEA", required: false, text, params: {} }],
    };
    const tips = scoutIdeas(deli, empty);
    expect(tips[0]).toContain("counter total");
    expect(tips.join(" ")).not.toMatch(/11\.99|chicken/);
    expect(scoutIdeas({ ...deli, reasons: [] }, empty).join(" ")).not.toContain("Delivery");
    const quick = { ...deli, timing: { ...deli.timing, usefulMinutes: 21 } };
    expect(scoutIdeas(quick, empty)[0]).toContain("21 min");
    const restricted = { ...empty, query: { ...request, diets: ["vegan"] } };
    expect(scoutIdeas(deli, restricted)[0]).toContain("ingredients");
  });

  it("returns stable, bounded, distinct ideas across every fixture without changing the plan", () => {
    for (const scenario of scenarios)
      for (const page of scenario.pages)
        for (const item of page.items) {
          const context = { ...empty, query: page.request };
          const before = JSON.stringify(item);
          const ideas = scoutIdeas(item, context);
          expect(ideas.length).toBeGreaterThan(0);
          expect(ideas.length).toBeLessThanOrEqual(3);
          expect(ideas.every((text) => text.length <= 90)).toBe(true);
          expect([...new Set(ideas)]).toEqual(scoutIdeas(item, context));
          expect(JSON.stringify(item)).toBe(before);
        }
  });
});

it("offers practical tips for a golf bay or an open mic, without guessing prices", () => {
  const golf = { ...gallery, category: { id: "activity", label: "Activity" },
    subtype: { id: "golf_simulator", label: "Golf simulator" } };
  expect(scoutIdeas(golf, empty)[0]).toContain("rental");
  expect(scoutIdeas(golf, { ...empty, query: date })[0]).toContain("share a bay");
  const mic = { ...gallery, category: { id: "bar", label: "Bar" }, subtype: { id: "karaoke", label: "Karaoke" } };
  expect(scoutIdeas(mic, empty)[0]).toContain("signups");
});
