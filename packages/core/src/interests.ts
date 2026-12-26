import type { Category } from "./categories.js";
import { ownValue } from "./lookup.js";

/**
 * What people like doing, in the words they would pick ("live music", "art"). A taste profile weighs
 * these, and every place and event maps onto them. Taste ranks; it never excludes, and nothing here
 * is shown as a fact about a place.
 */
export const INTERESTS = {
  live_music: "Live music",
  comedy: "Comedy",
  theatre: "Theatre & dance",
  film: "Movies",
  art: "Art",
  museums: "Museums & history",
  food: "Restaurants",
  cafes: "Cafés & sweets",
  drinks: "Bars & drinks",
  nightlife: "Nightlife",
  outdoors: "Parks & outdoors",
  games: "Games & activities",
  markets: "Markets & shopping",
  books: "Books & talks",
  sports: "Sports",
  festivals: "Festivals & fairs",
} as const satisfies Record<string, string>;

export type Interest = keyof typeof INTERESTS;

/** The table's own keys only: "constructor" or "__proto__" is not an interest. */
export function isInterest(x: string): x is Interest {
  return Object.hasOwn(INTERESTS, x);
}

/** How much a place or event is each interest: 1 is what it is, 0.5 is part of it. */
export type InterestStrengths = Partial<Record<Interest, number>>;

export const INTERESTS_OF_CATEGORY: Readonly<Record<Category, InterestStrengths>> = {
  restaurant: { food: 1 },
  cafe: { cafes: 1 },
  dessert: { cafes: 1 },
  bar: { drinks: 1, nightlife: 0.5 },
  nightclub: { nightlife: 1, drinks: 0.5 },
  museum: { museums: 1, art: 0.5 },
  gallery: { art: 1 },
  arts_centre: { art: 1, theatre: 0.5 },
  theatre: { theatre: 1 },
  cinema: { film: 1 },
  live_music: { live_music: 1, nightlife: 0.5 },
  community: {},
  market: { markets: 1, food: 0.5 },
  park: { outdoors: 1 },
  garden: { outdoors: 1 },
  waterfront: { outdoors: 1 },
  viewpoint: { outdoors: 1 },
  attraction: { museums: 0.5 },
  library: { books: 1 },
  bookshop: { books: 1, markets: 0.5 },
  bowling: { games: 1, sports: 0.5 },
  arcade: { games: 1 },
  activity: { games: 1 },
  // What happens there is the event's to say (its kinds, its title).
  event_site: {},
  other: {},
};

/** Kinds within a broad category ("activity", "attraction") that say more than the category does. */
export const INTERESTS_OF_SUBTYPE: Readonly<Record<string, InterestStrengths>> = {
  karaoke_box: { games: 1, nightlife: 0.5 },
  // A night out with a stake, not a game night: half a game, so "active" does not send anyone to the tables.
  casino: { nightlife: 1, games: 0.5 },
  escape_game: { games: 1 },
  miniature_golf: { games: 1, outdoors: 0.5 },
  ice_rink: { sports: 1, games: 0.5 },
  climbing: { sports: 1 },
  candle_making: { art: 1, games: 0.5 },
  bouldering: { sports: 1 },
  archery: { sports: 1 },
  ice_skating: { sports: 1, games: 0.5 },
  roller_skating: { sports: 1, games: 0.5 },
  pickleball: { sports: 1, games: 0.5 },
  badminton: { sports: 1, games: 0.5 },
  billiards: { games: 1, sports: 0.5 },
  jewelry_design: { art: 1, games: 0.5 },
  photo_booth: { art: 1, games: 0.5 },
  build_a_minifigure: { games: 1, art: 0.5 },
  golf_simulator: { sports: 1, games: 0.5 },
  tennis: { sports: 1 },
  table_tennis: { sports: 1, games: 0.5 },
  pottery_painting: { art: 1, games: 0.5 },
  plaster_painting: { art: 1, games: 0.5 },
  art_cafe: { art: 1, games: 0.5 },
  zoo: { outdoors: 1, museums: 0.5 },
  aquarium: { museums: 1 },
  theme_park: { games: 1, outdoors: 0.5 },
  // A theatre whose shows are stand-up or improv, and bars whose evening is games or comedy.
  comedy_club: { comedy: 1, nightlife: 0.5 },
  comedy_bar: { comedy: 1, drinks: 0.5, nightlife: 0.5 },
  bowling_bar: { games: 1, sports: 0.5, drinks: 0.5 },
  arcade_bar: { games: 1, drinks: 1, nightlife: 0.5 },
};

/**
 * What an event's title says it is ("Jazz on the Lawn", "Comedy Night", "Fireworks"). Whole words,
 * bounded phrases. Town calendars often supply no category. Keep hints here, separate from the
 * source's event kinds. A screening may be a health check and rock climbing isn't a concert.
 */
const TITLE_INTERESTS: readonly [RegExp, InterestStrengths][] = [
  [/\b(comedy|stand-?up(?![- ]paddle)|improv)\b/i, { comedy: 1 }],
  [/\bopen mic\b/i, { comedy: 0.5, live_music: 0.5 }],
  // A DJ credit alone says nothing about a live band. Keep independent performance cues and published kinds.
  [/\bdjs?\b/i, { nightlife: 1 }],
  [/\b(jazz|blues|concerts?|(?<!rubber |resistance |elastic |wedding )bands?|live[- ](?:music|sets?)|jam sessions?|battle of the bands|orchestra|symphony|quartet|gig|rock(?![- ](?:climb|painting|garden|wall))|hip-?hop|folk|choir|recital|salsa(?![- ](?:making|tasting)))\b/i, { live_music: 1 }],
  [/\b(films?|movies?|cinema|documentar(?:y|ies)|(?:outdoor|special|advance|sneak preview) screenings?|screening of)\b|^screening:/i, { film: 1 }],
  [/\b(musical|theat(?:re|er)|dance(?!\s+to\b)|ballet|opera|cabaret|burlesque|drag)\b/i, { theatre: 1 }],
  [/\b(exhibit(?:ion)?s?|art|opening reception|artist talk)\b/i, { art: 1 }],
  [/\b(arts and crafts|(?:crafts?|knitting|pottery|painting|drawing|watercolor) (?:workshop|circle|class|club|night)|paint[- ]along|origami|(?:pumpkin|rock) painting)\b/i, { art: 1 }],
  [/\b(paint[- ]your[- ]own (?:pottery|ceramics)|wheel[- ]throwing|hand[- ]?building with clay|paint (?:and|&) sip|(?:pottery|ceramics?|clay|mosaic|printmaking|candle[- ]making|watercolou?r) (?:studio|painting|workshops?|class(?:es)?|night|sessions?)|open (?:art|clay) studio)\b/i, { art: 1 }],
  [/\b(tours?|history|historic)\b/i, { museums: 1 }],
  [/\b(trivia|quiz|games? night|bingo|(?:board|tabletop|card)[- ]games?|chess|mah[- ]?jongg?|dungeons (?:and|&) dragons|lego club)\b/i, { games: 1 }],
  [/\b(readings?|authors?|books?|poetry|lectures?|talks?|panel|story[- ]?times?)\b/i, { books: 1 }],
  [/\b(markets?|flea|bazaar|craft fair|pop-?up shop)\b/i, { markets: 1 }],
  [/\b(festivals?|fairs?|parades?|block party|carnival|celebration)\b/i, { festivals: 1 }],
  [/\bfireworks\b/i, { festivals: 1, outdoors: 0.5 }],
  [/\b((?:nature|bird|wildflower|trail|garden|guided) walks?|(?:guided|family|nature|trail|sunset|winter) hikes?|hiking|birding|bird[- ]?watching|kayaking|canoeing|paddle[- ]?boarding)\b/i, { outdoors: 1 }],
  [/\b(yoga|5k|10k|race|marathon|baseball|basketball|soccer|football|hockey|tennis)\b/i, { sports: 1 }],
  [/\b((?:public|open|ice|roller)[- ]skat(?:e|ing)|rock[- ]climbing|bouldering|archery|pickleball|badminton|tai chi|zumba|pilates|fun run)\b/i, { sports: 1 }],
  // Drink is the outing (a wine tasting, a beer garden, a bar crawl); a tasting is one unless it says
  // it is food or coffee. isDrinkTitle reads this row: such an event is probably 21+ (engine ageLimitOf).
  [/\b(wine|beer|cocktails?|whisk(?:e)?y|bourbon|brew(?:ery|eries|fest)|(?:bar|pub) crawl|happy hour|(?<!\b(?:cheese|chocolate|ice cream|dessert|food|olive oil|honey|tea|coffee)\s)tastings?)\b/i, { drinks: 1 }],
  [/\b(cheese|chocolate|ice cream|dessert|olive oil|honey) tastings?\b/i, { food: 1 }],
  [/\b(tea|coffee) tastings?\b/i, { cafes: 1 }],
  [/\b(brunch|dinner|supper|food)\b/i, { food: 1 }],
];

/** Longest title read: event titles are short, and a runaway one should not cost anything. */
const MAX_TITLE = 200;

function add(into: InterestStrengths, from: InterestStrengths, scale = 1): void {
  for (const [k, v] of Object.entries(from) as [Interest, number][]) into[k] = Math.max(into[k] ?? 0, v * scale);
}

export function interestsOfTitle(title: string): InterestStrengths {
  const t = title.slice(0, MAX_TITLE);
  const out: InterestStrengths = {};
  for (const [re, strengths] of TITLE_INTERESTS) if (re.test(t)) add(out, strengths);
  return out;
}

/** Whether an event's title says drink is the outing: a wine tasting, a happy hour, a brewery night. */
export function isDrinkTitle(title: string): boolean {
  return (interestsOfTitle(title).drinks ?? 0) >= 1;
}

/**
 * The interests of a place (its category, or its subtype when that says more) or of an event at it.
 * An event's published kinds and title describe the outing. The host counts for half when
 * either identifies it, and in full when neither does.
 */
export function interestsOf(x: { category: Category; subtype?: string | null; title?: string | null; kinds?: readonly Interest[] }): InterestStrengths {
  const place: InterestStrengths = {};
  add(place, (x.subtype ? ownValue(INTERESTS_OF_SUBTYPE, x.subtype) : undefined) ?? INTERESTS_OF_CATEGORY[x.category]);
  // A sidewalk mural is still an outdoor stop, including for someone who skips outdoor plans.
  if (x.category === "viewpoint" && x.subtype === "public_art") place.art = 1;
  // A verified collection on public display is a reason to visit in its own right.
  if (x.category === "library" && x.subtype === "art_collection") place.art = 1;
  // Pool can be a standalone activity. At a bar, keep the bar interests too so a drinks skip still counts.
  if (x.category === "bar" && x.subtype === "billiards") add(place, INTERESTS_OF_CATEGORY.bar);
  if (!x.title && !x.kinds?.length) return place;
  const out = x.title ? interestsOfTitle(x.title) : {};
  for (const kind of x.kinds ?? []) out[kind] = 1;
  add(out, place, Object.keys(out).length ? 0.5 : 1);
  return out;
}
