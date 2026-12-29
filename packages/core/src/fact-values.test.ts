import { describe, expect, it } from "vitest";
import { validateFactValue } from "./fact-values.js";

describe("fact value schemas", () => {
  it("limits age discounts to a known lower price for one person", () => {
    const price = { currency: "USD", basis: "per_person", min: 15, max: 15, youthRate: { under: 20, amount: 12 } };
    expect(validateFactValue("price", price)).toBeNull();
    for (const change of [
      { youthRate: { under: 20, amount: 15 } }, { youthRate: { under: 19.5, amount: 12 } },
      { max: 16 }, { unknown: true }, { free: true }, { basis: "per_group" },
    ]) expect(validateFactValue("price", { ...price, ...change })).not.toBeNull();
  });

  it("requires a full week of per-player game rates with no competing quote", () => {
    const gameRates = Array(7).fill({ cents: 1798, change: { hour: 18, cents: 2298 } });
    const price = { currency: "USD", basis: "per_person", unknown: true, gameRates };
    expect(validateFactValue("price", price)).toBeNull();
    expect(validateFactValue("price", { ...price, gameRatesMayVary: true })).toBeNull();
    for (const change of [
      { gameRates: undefined, gameRatesMayVary: true },
      { gameRates: gameRates.slice(1) }, { gameRates: Array(7).fill({ cents: 0 }) },
      { gameRates: Array(7).fill({ cents: 1798, change: { hour: 24, cents: 2298 } }) },
      { free: true }, { min: 10 }, { basis: "per_group" }, { roomHour: 50 },
      { lane: { halfHourByDay: Array(7).fill(30), shoes: 5 } },
    ]) expect(validateFactValue("price", { ...price, ...change })).not.toBeNull();
  });

  it("requires a full week of local cutoffs and a higher peak floor", () => {
    const peak = { amount: 79, fromHourByDay: [0, 16, 16, 16, 16, 16, 0] };
    const price = { currency: "USD", basis: "per_person", unknown: true, roomHour: 65, roomHourIsMinimum: true, roomHourPeak: peak };
    expect(validateFactValue("price", price)).toBeNull();
    expect(validateFactValue("price", { ...price, roomHourIsMinimum: undefined })).not.toBeNull();
    for (const invalid of [{ amount: 64 }, { amount: 79.01 }, { fromHourByDay: [16] }, { fromHourByDay: Array(7).fill(24) }]) {
      expect(validateFactValue("price", { ...price, roomHourPeak: { ...peak, ...invalid } })).not.toBeNull();
    }
  });

  it("validates complete ordered rental schedules without changing flat or peak pricing", () => {
    const day = [{ fromHour: 0, amount: 36 }, { fromHour: 16, amount: 105 }, { fromHour: 19, amount: 88 }];
    const price = { currency: "USD", basis: "per_person", unknown: true, roomHour: 36, roomHourIsMinimum: true };
    expect(validateFactValue("price", { ...price, roomHourSchedule: Array(7).fill(day) })).toBeNull();
    for (const invalid of [[...day].reverse(), day.slice(1), [...day, day.at(-1)!]]) {
      expect(validateFactValue("price", { ...price, roomHourSchedule: Array(7).fill(invalid) })).not.toBeNull();
    }
    expect(validateFactValue("price", { ...price, roomHourSchedule: Array(6).fill(day) })).not.toBeNull();
    expect(validateFactValue("price", { ...price, roomHour: 35, roomHourSchedule: Array(7).fill(day) })).not.toBeNull();
    expect(validateFactValue("price", { ...price, roomHourIsMinimum: undefined, roomHourSchedule: Array(7).fill(day) })).not.toBeNull();
    expect(validateFactValue("price", { ...price, roomHourSchedule: Array(7).fill(day),
      roomHourPeak: { amount: 105, fromHourByDay: Array(7).fill(16) } })).not.toBeNull();
  });

  it("keeps room rentals separate from fixed prices and bowling rates", () => {
    const price = { currency: "USD", basis: "per_person", unknown: true, roomHour: 75 };
    expect(validateFactValue("price", { ...price, roomHourIsMinimum: true })).toBeNull();
    expect(validateFactValue("price", { ...price, roomHour: undefined, roomHourIsMinimum: true })).not.toBeNull();
    expect(validateFactValue("price", price)).toBeNull();
    expect(validateFactValue("price", { ...price, roomCapacity: 6 })).toBeNull();
    for (const change of [
      { free: true }, { unknown: false }, { roomHour: 0 }, { roomHour: 75.01 }, { min: 5 }, { max: 75 },
      { basis: "per_group" }, { currency: "EUR" }, { lane: { halfHourByDay: Array(7).fill(30), shoes: 5 } },
      { roomCapacity: 1 }, { roomCapacity: 2.5 }, { roomHour: undefined, roomCapacity: 6 },
    ]) expect(validateFactValue("price", { ...price, ...change })).not.toBeNull();
  });

  it("accepts a required additional purchase only on a base price without a known total", () => {
    const base = { currency: "USD", min: 15, extraPurchaseRequired: true };
    expect(validateFactValue("price", base)).toBeNull();
    for (const conflict of [{ free: true }, { unknown: true }, { max: 15 }, { min: undefined }]) {
      expect(validateFactValue("price", { ...base, ...conflict })).not.toBeNull();
    }
  });

  it("only accepts a lower published admission within a single local day", () => {
    const window = { weekday: 4, startMin: 1020, endMin: 1200 };
    const price = { currency: "USD", basis: "per_person", min: 18, reducedAdmission: { amount: 5, window } };
    expect(validateFactValue("price", price)).toBeNull();
    for (const over of [
      { free: true }, { unknown: true }, { basis: "per_group" }, { min: 4 }, { max: 20 },
      { reducedAdmission: { amount: 5, window: { ...window, endMin: 1500 } } },
      { reducedAdmission: { amount: 5, window: { ...window, endMin: 1000 } } },
    ]) expect(validateFactValue("price", { ...price, ...over })).not.toBeNull();
  });

  it("keeps intended audiences distinct from admission rules", () => {
    expect(validateFactValue("audience", { adults: true })).toBeNull();
    expect(validateFactValue("audience", { teensAndAdults: true })).toBeNull();
    expect(validateFactValue("audience", { teensAndAdults: true, minAge: 13 })).not.toBeNull();
    expect(validateFactValue("audience", { teensAndAdults: true, adults: true })).not.toBeNull();
    expect(validateFactValue("audience", { kids: true, maxAge: 8 })).toBeNull();
    expect(validateFactValue("audience", { kids: true, childProgram: { supervisionUnder: 9 } })).toBeNull();
    expect(validateFactValue("audience", { kids: true, childProgram: { supervisionUnder: -1 } })).not.toBeNull();
    expect(validateFactValue("audience", { childProgram: { supervisionUnder: 9 } })).not.toBeNull();
    expect(validateFactValue("audience", { adults: true, childProgram: { supervisionUnder: 9 } })).not.toBeNull();
    expect(validateFactValue("audience", { adults: true, kids: true })).not.toBeNull();
    expect(validateFactValue("audience", { adults: true, maxAge: 8 })).not.toBeNull();
  });

  it("accept every shape the OSM, first-party and founder paths emit", () => {
    const ok: [Parameters<typeof validateFactValue>[0], unknown][] = [
      ["name", { value: "Pete's Park Place Tavern" }],
      ["category", { value: "bowling" }],
      ["opening_hours", { osm: "Mo-Su 16:00-04:00" }],
      ["opening_hours", { weekly: [{ weekday: 5, startMin: 16 * 60, endMin: 28 * 60 }] }],
      ["business_status", { status: "operating" }],
      ["admission", { requirement: "reservation_available" }],
      ["price", { currency: "USD", free: true, basis: "per_person" }],
      ["price", { currency: "USD", basis: "per_person", unknown: true, paid: true }],
      ["price", { min: 15, max: 35, currency: "USD", basis: "per_person", tier: 2 }],
      ["price", { currency: "USD", basis: "per_person", unknown: true }],
      ["parking", { kind: "lot", cost: "free" }],
      ["wheelchair", { value: "limited" }],
      ["website", { value: "www.petesofbronxville.com" }],
      ["last_entry_offset", { minutes: 60 }],
      ["queue", { value: "short" }],
      ["age_limit", { minAge: 0 }],
      ["age_limit", { minAge: 21 }],
      ["content_rating", { system: "MPA", rating: "PG-13" }],
      ["event_kind", { interests: ["live_music"] }],
      ["event_kind", { interests: ["festivals", "outdoors", "food", "markets"] }],
      ["event_kind", { interests: ["outdoors"], weatherDependent: true }],
    ];
    for (const [attribute, value] of ok) expect(validateFactValue(attribute, value), `${attribute} ${JSON.stringify(value)}`).toBeNull();
  });

  it("take an event's kinds only as one to four interests", () => {
    for (const bad of [{ interests: [] }, { interests: ["teleportation"] }, { interests: ["__proto__"] }, { interests: ["constructor"] }, { interests: ["art", "film", "food", "books", "sports"] }, { interests: "art" }, { interests: ["art"], extra: 1 }]) {
      expect(validateFactValue("event_kind", bad), JSON.stringify(bad)).not.toBeNull();
    }
  });

  it("reject malformed values with a message naming the problem", () => {
    expect(validateFactValue("business_status", {})).toMatch(/^business_status\.status/);
    expect(validateFactValue("business_status", { status: "open-ish" })).toMatch(/business_status\.status/);
    expect(validateFactValue("business_status", { stauts: "operating" })).not.toBeNull(); // typo'd key
    expect(validateFactValue("admission", { requirement: "sometimes" })).not.toBeNull();
    expect(validateFactValue("last_entry_offset", { minutes: -5 })).not.toBeNull();
    expect(validateFactValue("price", { min: 40, max: 20, currency: "USD" })).toMatch(/min is above max/);
    expect(validateFactValue("price", { currency: "USD" })).toMatch(/free, unknown, or an amount/);
    expect(validateFactValue("opening_hours", { weekly: [{ weekday: 7, startMin: 0, endMin: 60 }] })).not.toBeNull();
    expect(validateFactValue("opening_hours", { weekly: [{ weekday: 1, startMin: 600, endMin: 500 }] })).toMatch(/end after it starts/);
    expect(validateFactValue("opening_hours", "Mo-Su 10:00-22:00")).not.toBeNull(); // bare string, not { osm }
    expect(validateFactValue("category", { value: "casino" })).not.toBeNull();
    expect(validateFactValue("parking", { kind: "multi-storey" })).not.toBeNull();
    expect(validateFactValue("age_limit", { value: "all_ages", minAge: 21 })).not.toBeNull(); // the old, contradiction-prone shape
    expect(validateFactValue("age_limit", { minAge: -1 })).not.toBeNull();
    expect(validateFactValue("age_limit", {})).not.toBeNull();
    expect(validateFactValue("content_rating", { system: "MPA", rating: "TV-14" })).not.toBeNull();
    expect(validateFactValue("content_rating", { system: "MPA", rating: "PG-13", minAge: 13 })).not.toBeNull();
  });

  it("restroom and kid facilities: what a record states, never a contradiction", () => {
    for (const value of [{ available: "yes" }, { available: "yes", wheelchair: "no" }, { wheelchair: "limited" }, { available: "no" }]) {
      expect(validateFactValue("restroom", value), JSON.stringify(value)).toBeNull();
    }
    expect(validateFactValue("restroom", {})).toMatch(/available or wheelchair/);
    expect(validateFactValue("restroom", { available: "no", wheelchair: "yes" })).toMatch(/no restroom/);
    expect(validateFactValue("restroom", { available: "customers" })).not.toBeNull(); // normalized to "yes" before a write
    expect(validateFactValue("kid_facilities", { highchair: "yes", changing_table: "no" })).toBeNull();
    expect(validateFactValue("kid_facilities", {})).toMatch(/at least one/);
    expect(validateFactValue("kid_facilities", { changing_table: "limited", kids_area: "limited" })).toBeNull();
    expect(validateFactValue("kid_facilities", { highchair: "limited" })).not.toBeNull(); // OSM has no partial high chair
    expect(validateFactValue("kid_facilities", { highchair: "2" })).not.toBeNull();
    expect(validateFactValue("kid_facilities", { playground: "yes" })).not.toBeNull();
  });

  it("links: https on a public host only, at the write boundary too", () => {
    expect(validateFactValue("links", { menu: "https://bageldepot.example/menu" })).toBeNull();
    for (const menu of ["https://169.254.169.254/", "https://[::1]/", "https://router.local/menu", "https://router.lan/menu", "https://router.home/menu", "https://nas.corp/menu", "http://bageldepot.example/menu"]) {
      expect(validateFactValue("links", { menu }), menu).not.toBeNull();
    }
  });

  it("keeps a solo minimum separate from bookable or shared prices", () => {
    const price = { currency: "USD", basis: "per_person", unknown: true, soloMinimum: 26 };
    expect(validateFactValue("price", price)).toBeNull();
    for (const change of [
      { min: 26 }, { unknown: false }, { free: true }, { soloMinimum: 0 },
      { basis: "per_group" }, { roomHour: 26 }, { soloMinimum: 26.001 },
    ]) expect(validateFactValue("price", { ...price, ...change })).not.toBeNull();
  });
});
