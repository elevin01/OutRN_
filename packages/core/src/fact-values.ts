import { z } from "zod";
import { CATEGORIES } from "./categories.js";
import { RESTROOM_AVAILABILITY, RESTROOM_WHEELCHAIR, type KidFacility, type Restroom } from "./amenities.js";
import { DIET_LEVELS, type DIETS } from "./diets.js";
import type { Attribute } from "./evidence.js";
import { DESTINATION_KINDS } from "./destinations.js";
import { isInterest } from "./interests.js";
import { isPublicWebHost } from "./urls.js";

/**
 * Runtime shapes for fact values, one per attribute (documented in evidence.ts). TypeScript types
 * are erased at runtime, so every write goes through validateFactValue: a malformed value from any
 * source (a connector bug, a founder's --json) is rejected at the writer instead of reaching the
 * engine. Schemas are strict: an unknown key is a typo, not an extension.
 */

const text = z.object({ value: z.string().trim().min(1).max(500) }).strict();
const oneOf = <T extends [string, ...string[]]>(values: T) => z.object({ value: z.enum(values) }).strict();
const minutes = z.object({ minutes: z.number().int().min(0).max(1440) }).strict();
/** A link we may put in front of a user: https on a public host, no credentials, a sane length. */
const httpsUrl = z
  .string()
  .max(500)
  .refine((s) => {
    try {
      const u = new URL(s);
      return u.protocol === "https:" && !u.username && !u.password && isPublicWebHost(u.hostname);
    } catch {
      return false;
    }
  }, "must be an https URL");

const weeklyInterval = z
  .object({ weekday: z.number().int().min(0).max(6), startMin: z.number().int().min(0).max(1440), endMin: z.number().int().max(2880) })
  .strict()
  .refine((iv) => iv.endMin > iv.startMin, "interval must end after it starts");

// The cost of the suggested order or activity, never an admission price.
const ideaBudget = z.object({
  perPerson: z.number().positive().max(10000),
  alternatives: z.array(z.object({
    perPerson: z.number().min(0).max(10000),
    text: z.string().trim().min(3).max(125),
    solo: z.string().trim().min(3).max(125).optional(),
  }).strict()).max(5).optional(),
}).strict().refine((b) => !b.alternatives || b.alternatives.every((alt) => alt.perPerson < b.perPerson), "alternative must cost less");
export type IdeaBudget = z.infer<typeof ideaBudget>;

// Local hour when the higher hourly floor begins, Sunday first. Zero means all day.
const roomHourPeak = z.object({
  amount: z.number().positive().multipleOf(0.02),
  fromHourByDay: z.array(z.number().int().min(0).max(23)).length(7),
}).strict();
export type RoomHourPeak = z.infer<typeof roomHourPeak>;

// Complete local days, Sunday first. Each rate holds until the next change.
const roomHourSchedule = z.array(z.array(z.object({
  fromHour: z.number().int().min(0).max(23),
  amount: z.number().positive().multipleOf(0.02),
}).strict()).min(1).max(24).refine((day) =>
  day[0]?.fromHour === 0 && day.every((band, index) => index === 0 || band.fromHour > day[index - 1]!.fromHour),
  "room rate bands must start at midnight and increase by local hour")).length(7);
export type RoomHourSchedule = z.infer<typeof roomHourSchedule>;

// One half-hour lane, Sunday first. Shoe rental is per player.
const laneRates = z.object({
  halfHourByDay: z.array(z.number().positive()).length(7),
  shoes: z.number().nonnegative(),
  maxPlayers: z.number().int().min(2).optional(),
}).strict();
export type LaneRates = z.infer<typeof laneRates>;

// One walk-in game per player including shoe rental, Sunday first.
const gameRates = z.array(z.object({
  cents: z.number().int().positive(),
  change: z.object({
    hour: z.number().int().min(1).max(23), cents: z.number().int().positive(),
  }).strict().optional(),
}).strict()).length(7);
export type GameRates = z.infer<typeof gameRates>;

// Published admission for a local, same-day entry window.
const reducedAdmission = z.object({
  amount: z.number().positive(),
  window: weeklyInterval.refine((iv) => iv.endMin <= 1440, "admission window must end the same day"),
}).strict();
export type ReducedAdmission = z.infer<typeof reducedAdmission>;

export const youthRate = z.object({
  under: z.number().int().positive().max(120),
  amount: z.number().positive().max(10000).multipleOf(0.01),
}).strict();
export type YouthRate = z.infer<typeof youthRate>;

const price = z
  .object({
    currency: z.string().length(3),
    basis: z.enum(["per_person", "per_group"]).optional(),
    extraPurchaseRequired: z.literal(true).optional(),
    free: z.boolean().optional(),
    unknown: z.boolean().optional(),
    paid: z.boolean().optional(),
    /** Lower bound for one visitor only. Neither a quote nor a group rate. */
    soloMinimum: z.number().positive().max(10000).multipleOf(0.01).optional(),
    /** With unknown USD per-person pricing, the published minimum can rule out a budget. */
    min: z.number().nonnegative().optional(),
    max: z.number().nonnegative().optional(),
    /** Lower and upper per-person rates for the same outing, before and after gear rental. */
    rangeIncludesRental: z.literal(true).optional(),
    youthRate: youthRate.optional(),
    lane: laneRates.optional(),
    gameRates: gameRates.optional(),
    /** The operator publishes a schedule but says the walk-in rate can vary by visit. */
    gameRatesMayVary: z.literal(true).optional(),
    /** Flat rental for a private room for one hour, with an exact two-way split in cents. */
    roomHour: z.number().positive().multipleOf(0.02).optional(),
    /** Published maximum people sharing the hourly rate for a group room. */
    roomCapacity: z.number().int().min(2).optional(),
    /** A starting rate can rule out a booking but cannot confirm its final price. */
    roomHourIsMinimum: z.literal(true).optional(),
    roomHourPeak: roomHourPeak.optional(),
    roomHourSchedule: roomHourSchedule.optional(),
    reducedAdmission: reducedAdmission.optional(),
    /** Per-person rates when booking for two. Peak hours are local to the venue. */
    forTwo: z.object({
      standard: z.number().positive(),
      peak: z.number().positive(),
      /** When two pay the highest rate, the group range starts at min or this peak floor. */
      groupPeakMinimum: z.number().positive().optional(),
      plusTax: z.literal(true).optional(),
      peakAfterHour: z.array(z.object({
        weekday: z.number().int().min(0).max(6), hour: z.number().int().min(0).max(23),
      }).strict()).min(1).max(7),
    }).strict().optional(),
    /** A project for each participant, never an admission quote. */
    projectMinimum: z.number().positive().max(10000).multipleOf(0.01).optional(),
    /** priceRange "$$" → 2 (first-party JSON-LD). */
    tier: z.number().int().min(1).max(4).optional(),
  })
  .strict()
  .refine((p) => !p.rangeIncludesRental || (p.basis === "per_person" && !p.free && !p.unknown &&
    p.min !== undefined && p.max !== undefined && p.max > p.min), "rental needs a per-person price range")
  .refine((p) => !p.youthRate || (p.currency === "USD" && p.basis === "per_person" && !p.free && !p.unknown &&
    !p.forTwo && !p.reducedAdmission && p.min !== undefined && p.max === p.min && p.youthRate.amount < p.min),
    "youth rate needs a higher fixed per-person price")
  .refine((p) => !p.reducedAdmission || (p.basis === "per_person" && p.currency === "USD" && !p.free && !p.unknown &&
    !p.forTwo && !p.lane && p.min !== undefined && p.reducedAdmission.amount < p.min &&
    (p.max === undefined || p.min === p.max)), "reduced admission needs a higher fixed per-person price")
  .refine((p) => !p.gameRates || (p.unknown && !p.free && !p.lane && !p.roomHour && p.basis === "per_person" &&
    p.currency === "USD" && p.min === undefined && p.max === undefined), "game rates need a start time before quoting per person")
  .refine((p) => !p.gameRatesMayVary || !!p.gameRates, "a game rate warning needs a published schedule")
  .refine((p) => !p.roomCapacity || !!p.roomHour, "room capacity needs an hourly amount")
  .refine((p) => !p.roomHourIsMinimum || !!p.roomHour, "a starting room rate needs an hourly amount")
  .refine((p) => !p.roomHourPeak || (p.roomHourIsMinimum && p.roomHour && p.roomHourPeak.amount > p.roomHour),
    "a peak floor needs a lower starting room rate")
  .refine((p) => !p.roomHourSchedule || (p.roomHourIsMinimum && !p.roomHourPeak &&
    Math.min(...p.roomHourSchedule.flat().map(({ amount }) => amount)) === p.roomHour),
    "scheduled room floors must match the base rate and cannot use a separate peak")
  .refine((p) => !p.roomHour || (p.unknown && !p.free && !p.lane && p.basis === "per_person" && p.currency === "USD" &&
    p.min === undefined && p.max === undefined), "room rates need a party size before quoting per person")
  .refine((p) => !p.lane || (p.unknown && !p.free && p.basis === "per_person" && p.currency === "USD" &&
    p.min === undefined && p.max === undefined), "lane rates need a party size before quoting per person")
  .refine((p) => !p.soloMinimum || (p.unknown && !p.free && !p.lane && !p.gameRates && !p.roomHour &&
    p.basis === "per_person" && p.currency === "USD" && p.min === undefined && p.max === undefined),
    "a solo minimum requires an otherwise unknown price")
  .refine((p) => !p.forTwo || (p.basis === "per_person" && !p.free && !p.unknown && p.currency === "USD" &&
    p.min !== undefined && p.max !== undefined && p.min <= p.forTwo.standard && p.forTwo.standard <= p.forTwo.peak &&
    (p.forTwo.groupPeakMinimum === undefined || (p.min <= p.forTwo.groupPeakMinimum &&
      p.forTwo.groupPeakMinimum <= p.forTwo.peak && p.max === p.forTwo.peak)) &&
    p.forTwo.peak <= p.max), "two-person rate must be within the published per-person range")
  .refine((p) => !p.projectMinimum || (p.unknown && p.currency === "USD" && p.basis === "per_person" &&
    Object.keys(p).every(k => ["projectMinimum", "unknown", "currency", "basis"].includes(k))),
    "project minimum cannot supply a final price or a competing quote")
  .refine((p) => p.min === undefined || p.max === undefined || p.min <= p.max, "price min is above max")
  .refine((p) => !p.extraPurchaseRequired || (!p.free && !p.unknown && p.min !== undefined && p.max === undefined),
    "an extra purchase requires a base price without a known total")
  .refine((p) => p.free === true || p.unknown === true || p.min !== undefined || p.max !== undefined, "price needs free, unknown, or an amount");

export type BookingRates = NonNullable<z.infer<typeof price>["forTwo"]>;

const dietLevel = z.enum(DIET_LEVELS).optional();
const yesNo = z.enum(["yes", "no"]).optional();
const yesLimitedNo = z.enum(["yes", "limited", "no"]).optional();

const hours = z.union([
  z.object({ osm: z.string().trim().min(1).max(1000) }).strict(),
  z.object({ weekly: z.array(weeklyInterval).min(1).max(100) }).strict(),
]);

/** Meeting either threshold is sufficient. Height isn't collected in a search. */
export const ageOrHeight = z.object({
  years: z.number().int().min(1).max(25),
  inches: z.number().int().min(1).max(96),
}).strict();
export type AgeOrHeight = z.infer<typeof ageOrHeight>;

/** True covers all minors. Some all-ages venues require supervision only below a stated age. */
export const adultCompanionRule = z.union([
  z.literal(true),
  z.object({ underAge: z.number().int().min(1).max(18) }).strict(),
]);
export type AdultCompanionRule = z.infer<typeof adultCompanionRule>;

export const FACT_VALUE_SCHEMAS = {
  name: text,
  address: text,
  category: z.object({ value: z.enum(CATEGORIES) }).strict(),
  opening_hours: hours,
  kitchen_hours: hours,
  happy_hours: hours,
  outdoor_seating: oneOf(["yes", "no"]),
  diets: z
    .object({ vegetarian: dietLevel, vegan: dietLevel, gluten_free: dietLevel, halal: dietLevel, kosher: dietLevel } satisfies Record<keyof typeof DIETS, unknown>)
    .strict()
    .refine((d) => Object.keys(d).length > 0, "diets needs at least one diet"),
  internet_access: oneOf(["wlan", "yes", "wired", "terminal", "no"]),
  last_entry_offset: minutes,
  admission: z.object({ requirement: z.enum(["walk_in", "reservation", "reservation_available", "ticket", "tour_only", "members_only", "unknown"]) }).strict(),
  admission_status: z.object({ status: z.enum(["confirmed", "unconfirmed", "sold_out", "cancelled"]) }).strict(),
  price,
  min_useful_minutes: minutes,
  business_status: z.object({ status: z.enum(["operating", "closed_permanently", "closed_temporarily"]) }).strict(),
  scheduled_closure: z.object({ at: z.string().datetime() }).strict(),
  takeout: oneOf(["yes", "no", "only"]),
  menu_preview: z.object({
    items: z.array(z.object({
      name: z.string().trim().min(1).max(65).regex(/^[^<>\x00-\x1f]+$/),
      cents: z.number().int().positive().max(100_000),
    }).strict()).min(1).max(3),
  }).strict(),
  links: z
    .object({ instagram: httpsUrl.optional(), facebook: httpsUrl.optional(), menu: httpsUrl.optional() })
    .strict()
    .refine((l) => Object.keys(l).length > 0, "links needs at least one link"),
  website: text,
  phone: text,
  indoor_outdoor: oneOf(["indoor", "covered", "outdoor", "mixed"]),
  parking: z
    .object({ kind: z.enum(["lot", "street", "garage", "none", "unknown"]), cost: z.enum(["free", "paid", "unknown"]).optional(), note: z.string().max(300).optional() })
    .strict(),
  wheelchair: oneOf(["yes", "limited", "no", "unknown"]),
  restroom: z
    .object({ available: z.enum(RESTROOM_AVAILABILITY).optional(), wheelchair: z.enum(RESTROOM_WHEELCHAIR).optional() } satisfies Record<keyof Restroom, unknown>)
    .strict()
    .refine((r) => r.available !== undefined || r.wheelchair !== undefined, "restroom needs available or wheelchair")
    .refine((r) => !(r.available === "no" && r.wheelchair !== undefined), "a place with no restroom has no restroom access to describe"),
  kid_facilities: z
    .object({ highchair: yesNo, changing_table: yesLimitedNo, kids_area: yesLimitedNo } satisfies Record<KidFacility, unknown>)
    .strict()
    .refine((k) => Object.keys(k).length > 0, "kid_facilities needs at least one facility"),
  subtype: z.object({ value: z.string().regex(/^[a-z0-9_]{2,40}$/, "subtype is a lowercase slug, e.g. miniature_golf") }).strict(),
  cuisine: z
    .object({ values: z.array(z.string().regex(/^[a-z0-9_]{2,40}$/, "a cuisine is a lowercase slug, e.g. italian")).min(1).max(8) })
    .strict()
    .refine((c) => new Set(c.values).size === c.values.length, "cuisines are listed once each"),
  // One number, so it cannot contradict itself: 0 = no age limit, 16 = 16+, 21 = 21+.
  age_limit: z.object({ minAge: z.number().int().min(0).max(25) }).strict(),
  content_rating: z.object({
    system: z.literal("MPA"),
    rating: z.enum(["G", "PG", "PG-13", "R", "NC-17", "NR"]),
  }).strict(),
  event_kind: z.object({
    interests: z.array(z.string().refine(isInterest, "not an interest")).min(1).max(4),
    programCategory: z.literal("gallery").optional(),
    selfPaced: z.literal(true).optional(), weatherDependent: z.literal(true).optional(),
  }).strict().refine(kind => !kind.programCategory || kind.interests.includes("art"),
    "gallery programs need the art interest"),
  // Why, in a line ("carriage roads around a lake"): lower case, to sit in a sentence on the card.
  entry_rules: z.object({
    ageOrHeight: ageOrHeight.optional(),
    // After the schedule expires these are conservative exclusions only, never proof of admission.
    reviewAfter: z.string().datetime().optional(),
    ageFloor: z.number().int().min(1).max(25).optional(),
    leadMinutes: z.number().int().min(1).max(120).optional(),
    requiresAdultCompanion: adultCompanionRule.optional(),
    schoolPermissionHours: hours.optional(),
    familyOnly: z.literal(true).optional(),
    requiresGroup: z.literal(true).optional(),
    requires21PlusGuest: z.literal(true).optional(),
    requiresAdultBooker: z.literal(true).optional(),
    adultsFromHour: z.number().int().min(12).max(23).optional(),
    guardianAfter: z.object({
      underAge: z.number().int().min(1).max(18),
      hour: z.number().int().min(12).max(23),
    }).strict().optional(),
  }).strict(),
  outing_tip: z.object({
    budget: ideaBudget.optional(),
    text: z.string().trim().min(3).max(125),
    weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    solo: z.string().trim().min(3).max(125).optional(),
    date: z.string().trim().min(3).max(125).optional(),
    family: z.string().trim().min(3).max(125).optional(),
    friends: z.string().trim().min(3).max(125).optional(),
    typical: z.number().int().min(1).max(480).optional(),
    suggestedMinimum: z.number().int().min(1).max(480).optional(),
    session: z.object({
      extraPerPerson: z.number().min(0).max(10000).optional(),
      dates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).min(1).max(90),
      start: z.number().int().min(0).max(1439),
      minutes: z.number().int().min(1).max(480),
      text: z.string().trim().min(3).max(125),
    }).strict().optional(),
  }).strict(),
  destination: z.object({ kind: z.enum(DESTINATION_KINDS), note: z.string().min(3).max(120).optional() }).strict(),
  audience: z.union([
    z.object({
      kids: z.literal(true),
      maxAge: z.number().int().min(0).max(17).optional(),
      childProgram: z.object({ supervisionUnder: z.number().int().min(1).max(18).optional() }).strict().optional(),
    }).strict(),
    z.object({ adults: z.literal(true) }).strict(),
    z.object({ teensAndAdults: z.literal(true) }).strict(),
  ]),
  popularity: z.object({ score: z.number().min(0).max(1), source: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/), rank: z.number().int().min(1).max(1000).optional() }).strict(),
  crowd_level: oneOf(["quiet", "moderate", "busy"]),
  queue: oneOf(["none", "short", "long"]),
  open_state: oneOf(["open", "closed"]),
} satisfies Record<Attribute, z.ZodTypeAny>;

/** null when the value has the attribute's shape; otherwise a message naming what is wrong. */
export function validateFactValue(attribute: Attribute, value: unknown): string | null {
  const schema = FACT_VALUE_SCHEMAS[attribute] as z.ZodTypeAny | undefined;
  if (!schema) return `no value schema for attribute ${attribute}`;
  const r = schema.safeParse(value);
  if (r.success) return null;
  const issue = r.error.issues[0]!;
  return `${attribute}${issue.path.length ? "." + issue.path.join(".") : ""}: ${issue.message}`;
}
