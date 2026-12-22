import { describe, expect, it } from "vitest";
import { CATEGORIES } from "./categories.js";
import { INTERESTS, interestsOf, interestsOfTitle, isDrinkTitle, isInterest } from "./interests.js";

describe("interests", () => {
  it("are the table's own keys only", () => {
    expect(isInterest("live_music")).toBe(true);
    for (const k of ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf", ""]) expect(isInterest(k), k).toBe(false);
  });

  it("recognizes the activity even at an unlikely host", () => {
    for (const subtype of ["jewelry_design", "photo_booth", "pottery_painting", "plaster_painting", "art_cafe"]) {
      expect(interestsOf({ category: "activity", subtype })).toEqual({ art: 1, games: 0.5 });
    }
    for (const title of ["Paint-your-own pottery", "Hand-building with clay", "Wheel throwing", "Ceramics workshop"]) {
      expect(interestsOf({ category: "cafe", title }).art).toBe(1);
    }
    for (const subtype of ["golf_simulator", "table_tennis", "archery", "pickleball", "roller_skating", "badminton"]) {
      expect(interestsOf({ category: "activity", subtype }).sports).toBe(1);
    }
    expect(interestsOfTitle("Intro to archery").sports).toBe(1);
    for (const title of ["Pop-up band on the pier", "Acoustic jam session", "Live set at the bakery"]) {
      expect(interestsOfTitle(title).live_music).toBe(1);
    }
    for (const title of ["Resistance bands class", "Rubber band printing", "Ceramics sale", "Pottery Barn"]) {
      expect(interestsOfTitle(title)).toEqual({});
    }
  });

  it("map every category, and only onto interests", () => {
    for (const category of CATEGORIES) {
      for (const [k, v] of Object.entries(interestsOf({ category }))) {
        expect(isInterest(k), `${category} → ${k}`).toBe(true);
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
    expect(interestsOf({ category: "activity", subtype: "billiards" })).toEqual({ games: 1, sports: 0.5 });
    expect(interestsOf({ category: "bar", subtype: "billiards" })).toEqual({ games: 1, sports: 0.5, drinks: 1, nightlife: 0.5 });
    expect(interestsOf({ category: "bar" })).toEqual({ drinks: 1, nightlife: 0.5 });
    expect(interestsOf({ category: "gallery" })).toEqual({ art: 1 });
  });

  it("read a subtype when it says more than the category, and never a prototype key", () => {
    expect(interestsOf({ category: "viewpoint", subtype: "public_art" })).toEqual({ art: 1, outdoors: 1 });
    expect(interestsOf({ category: "viewpoint" })).toEqual({ outdoors: 1 });
    expect(interestsOf({ category: "library", subtype: "art_collection" })).toEqual({ books: 1, art: 1 });
    expect(interestsOf({ category: "library" })).toEqual({ books: 1 });
    expect(interestsOf({ category: "gallery", subtype: "installation_art" })).toEqual({ art: 1 });
    expect(interestsOf({ category: "activity", subtype: "climbing" })).toEqual({ sports: 1 });
    expect(interestsOf({ category: "attraction", subtype: "zoo" })).toEqual({ outdoors: 1, museums: 0.5 });
    // A casino is a night out first: an "active" mood (games) only half matches it.
    expect(interestsOf({ category: "activity", subtype: "casino" })).toEqual({ nightlife: 1, games: 0.5 });
    // A comedy club is comedy, not theatre; an arcade bar is games as much as drinks.
    expect(interestsOf({ category: "theatre", subtype: "comedy_club" })).toEqual({ comedy: 1, nightlife: 0.5 });
    expect(interestsOf({ category: "bar", subtype: "comedy_bar" })).toEqual({ comedy: 1, drinks: 0.5, nightlife: 0.5 });
    expect(interestsOf({ category: "bar", subtype: "arcade_bar" })).toEqual({ games: 1, drinks: 1, nightlife: 0.5 });
    for (const subtype of ["constructor", "__proto__", "toString", "valueOf"]) expect(interestsOf({ category: "activity", subtype })).toEqual({ games: 1 });
  });

  it("read an event's title first, and the place it is held at for half", () => {
    expect(interestsOf({ category: "park", title: "Jazz on the Lawn" })).toEqual({ live_music: 1, outdoors: 0.5 });
    expect(interestsOf({ category: "bar", title: "Comedy Night" })).toEqual({ comedy: 1, drinks: 0.5, nightlife: 0.25 });
    expect(interestsOf({ category: "waterfront", title: "Fireworks over the river" })).toEqual({ festivals: 1, outdoors: 0.5 });
    // A title that says nothing is the place's outing.
    expect(interestsOf({ category: "museum", title: "The Tenement Follies" })).toEqual({ museums: 1, art: 0.5 });
  });

  it("separates DJ credits from independent evidence of live music", () => {
    expect(interestsOfTitle("Dance to three decades of vinyl with DJ Vinnie Campisi")).toEqual({ nightlife: 1 });
    expect(interestsOfTitle("Guest DJs at brunch")).toEqual({ nightlife: 1, food: 1 });
    expect(interestsOfTitle("Jazz quartet followed by a DJ set")).toEqual({ nightlife: 1, live_music: 1 });
    expect(interestsOf({ category: "event_site", title: "DJ and friends", kinds: ["live_music"] }).live_music).toBe(1);
    expect(interestsOfTitle("Django tribute")).toEqual({});
  });

  it("distinguishes an invitation to dance from a dance performance", () => {
    expect(interestsOfTitle("Dance to Balkan jazz")).toEqual({ live_music: 1 });
    expect(interestsOfTitle("Decorate a cupcake and dance to the kids’ confetti countdown").theatre).toBeUndefined();
    expect(interestsOfTitle("Watch 30 dance companies perform short pieces").theatre).toBe(1);
    expect(interestsOfTitle("Dance Tonight").theatre).toBe(1);
    expect(interestsOfTitle("Dance to the orchestra after the ballet").theatre).toBe(1);
  });

  it("match whole words only", () => {
    for (const title of ["Rockwood Sessions", "Detour", "Smart Talkers", "Affairs of State", "Bandwidth"]) {
      const got = interestsOfTitle(title);
      expect(got.live_music ?? 0, title).toBe(0);
      expect(got.museums ?? 0, title).toBe(0);
      expect(got.art ?? 0, title).toBe(0);
      expect(got.festivals ?? 0, title).toBe(0);
    }
    expect(interestsOfTitle("Stand-up at Eight")).toEqual({ comedy: 1 });
    expect(interestsOfTitle("Open mic")).toEqual({ comedy: 0.5, live_music: 0.5 });
  });

  it("match specific activities at a community venue even when the calendar gives no category", () => {
    const examples = {
      games: ["Board-Game Night", "Tabletop Games", "Chess Club", "Mah Jongg", "Dungeons & Dragons"],
      live_music: ["Live Music at the Waterfront", "Live-Music Sundays", "Jazz on the Lawn"],
      sports: ["Public Skate", "Join a public ice skating session ($7 skate rentals)", "Rock Climbing", "Pickleball"],
      film: ["Film Screening", "Movies in the Park", "Outdoor Screening", "Screening of The Red Shoes"],
      outdoors: ["Bird Walk", "Family Hike", "Stand-up Paddleboarding", "Kayaking on the Hudson"],
      art: ["Rock Painting", "Pottery Workshop", "Knitting Circle"],
      books: ["Story Time", "Family Storytime"],
    };
    for (const [interest, titles] of Object.entries(examples)) {
      for (const title of titles) expect(interestsOf({ category: "community", title }), title).toEqual({ [interest]: 1 });
    }
    expect(interestsOf({ category: "library", title: "Chess Club" })).toEqual({ games: 1, books: 0.5 });
  });

  it("do not read municipal business or health services as recreation", () => {
    for (const title of ["Health Screenings", "Vision Screening", "Planning Board", "Tax Hike", "Community Walk-In Clinic", "Hearing Screening", "Skate Park Renovation"]) {
      expect(interestsOfTitle(title), title).toEqual({});
    }
  });

  it("read drink as the outing, and a food tasting as food", () => {
    for (const t of ["Wine Tasting", "Happy Hour", "Craft Brewery Night", "Beer Garden", "Pub Crawl", "Whiskey Flight", "Tasting Night"]) {
      expect(interestsOfTitle(t).drinks, t).toBe(1);
      expect(isDrinkTitle(t), t).toBe(true);
    }
    for (const t of ["Cheese Tasting", "Chocolate tasting", "Ice Cream Tasting", "Coffee Tasting", "Jazz Night", "Barbershop Quartet"]) {
      expect(interestsOfTitle(t).drinks ?? 0, t).toBe(0);
      expect(isDrinkTitle(t), t).toBe(false);
    }
    expect(interestsOfTitle("Cheese Tasting")).toEqual({ food: 1 });
    expect(interestsOfTitle("Coffee Tasting")).toEqual({ cafes: 1 });
  });

  it("read a runaway title quickly, and only its start", () => {
    const long = "a".repeat(100_000) + " jazz";
    const t0 = performance.now();
    expect(interestsOfTitle(long)).toEqual({});
    expect(interestsOfTitle(`jazz ${"-".repeat(100_000)}`)).toEqual({ live_music: 1 });
    expect(performance.now() - t0).toBeLessThan(200);
  });

  it("have labels", () => {
    for (const [id, label] of Object.entries(INTERESTS)) expect(label.length, id).toBeGreaterThan(2);
  });
});
