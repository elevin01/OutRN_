import { expect, it } from "vitest";
import { guideEvents } from "./seasonal.js";

const now = new Date("2026-12-19T15:00:00Z");
const shows = (at = now, area = "les") => guideEvents(at, area).filter(
  (e) => /^show:(review-mode|braided|absolutely-not-second-adolescence|freeda-lou-amelia-saul):2026-12-/.test(e.id),
);

it("keeps East Village comedy and live music distinct, with show times, ticket prices and age limits", () => {
  const dates = shows();
  expect(dates).toMatchObject([
    { title: expect.stringContaining("Review Mode"), kinds: ["comedy"], price: { min: 15 },
      start: "2026-12-24T00:30:00.000Z", end: "2026-12-24T02:00:00.000Z" },
    { title: expect.stringContaining("Absolutely Not"), kinds: ["live_music"], price: { min: 13.22 },
      start: "2026-12-30T00:00:00.000Z", end: null },
    { title: expect.stringContaining("Freeda Lou"), kinds: ["live_music"], price: { min: 20.07 },
      start: "2026-12-30T23:30:00.000Z", end: null },
    { title: expect.stringContaining("Braided"), kinds: ["comedy"], price: { min: 15 },
      start: "2026-12-31T00:00:00.000Z", end: "2026-12-31T01:30:00.000Z" },
  ]);
  for (const e of dates) {
    expect(e).toMatchObject({ atBar: true, minAge: 21, admission: "ticket", price: { max: null, currency: "USD" } });
    expect(e.selfPaced).toBeUndefined();
  }
  expect(shows(now, "yonkers")).toEqual([]);
});

it("retires Berlin gigs at show time without guessing an end, and comedy at its published finish", () => {
  expect(shows(new Date("2026-12-30T00:00:00Z")).map(e => e.place)).toMatchObject([
    { name: "Berlin Under A" }, { name: "Club Cumming" },
  ]);
  expect(shows(new Date("2026-12-30T23:30:00Z"))).toMatchObject([{ place: { name: "Club Cumming" } }]);
  expect(shows(new Date("2026-12-31T01:30:00Z"))).toEqual([]);
});
