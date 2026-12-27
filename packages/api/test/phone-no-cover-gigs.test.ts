import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const delancey = { lat: 40.7185, lon: -73.9876 };
const astorPlace = { lat: 40.73047, lon: -73.9892 };
const peckSlip = { lat: 40.7088, lon: -74.0021 };

function music({ at, windowMinutes, youngestAge = 21, maxCents = 0, company = "friends", origin = delancey, firmReturn = false }: {
  at: string;
  windowMinutes: number;
  youngestAge?: number;
  maxCents?: number;
  company?: string;
  origin?: typeof delancey;
  firmReturn?: boolean;
}) {
  const now = new Date(at + ":00-05:00");
  const read = (body: unknown) => RecommendationResponse.parse(search(body, now, [], policies, false));
  let response = read({
    areaId: "les", origin, travelMode: "walk",
    windowMinutes, company, youngestAge, eventsOnly: true, categories: ["live_music"],
    taste: [{ interest: "live_music", weight: 1 }],
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
    ...(firmReturn && { backBy: new Date(+now + windowMinutes * 60_000).toISOString() }),
  });
  const items = [...response.items];
  while (response.page.nextCursor) {
    response = read({ cursor: response.page.nextCursor });
    items.push(...response.items);
  }
  return items;
}

it.each([
  {
    at: "2026-12-27T16:12", origin: astorPlace, windowMinutes: 90, company: "family", youngestAge: 10,
    placeName: "Sugar Mouse", ageLimit: null, startsAt: "2026-12-27T21:30:00.000Z", endsAt: "2026-12-28T00:30:00.000Z",
    usefulMinutes: 65, early: "2026-12-27T15:25", rsvpCutoff: "3:30pm",
    tooLate: "2026-12-27T16:28", unlisted: "2026-12-28T16:12",
  },
  {
    at: "2026-12-29T20:12", origin: delancey, windowMinutes: 100, company: "friends", youngestAge: 25,
    placeName: "Sour Mouse", ageLimit: { minAge: 21 }, startsAt: "2026-12-30T01:30:00.000Z", endsAt: "2026-12-30T04:59:00.000Z",
    usefulMinutes: 76, early: "2026-12-29T19:25", rsvpCutoff: "7:30pm",
    tooLate: "2026-12-29T20:28", unlisted: "2026-12-31T20:45",
  },
])("fits the NY Blues Rockets at $placeName before a firm return", ({
  at, origin, windowMinutes, company, youngestAge, placeName, ageLimit, startsAt, endsAt, usefulMinutes,
  early, rsvpCutoff, tooLate, unlisted,
}) => {
  const request = { at, origin, windowMinutes, company, youngestAge, firmReturn: true };
  const [pick] = music(request);
  expect(pick).toMatchObject({
    placeName, name: expect.stringContaining("NY Blues Rockets"), status: "check_first",
    ageLimit, price: { kind: "free", evidence: "published" },
    event: { startsAt, endsAt, lateEntry: null }, timing: { usefulMinutes },
  });
  expect(pick?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");
  expect(pick?.copy.sentence).toContain(`Online RSVP closes at ${rsvpCutoff}`);
  expect(pick?.copy.sentence).toContain("check door entry before leaving");
  expect(pick?.copy.sentence).toContain("drink minimum");
  const beforeRsvpCutoff = music({ ...request, at: early, windowMinutes: 150 }).find(item => item.name.includes("NY Blues Rockets"));
  expect(beforeRsvpCutoff).toMatchObject({ status: "check_first" });
  for (const change of [{ windowMinutes: 45 }, { at: tooLate }, { at: unlisted }]) {
    expect(music({ ...request, ...change }).some(item => item.name.includes("NY Blues Rockets"))).toBe(false);
  }
  if (placeName === "Sour Mouse") {
    expect(music({ ...request, youngestAge: 20 }).some(item => item.name.includes("NY Blues Rockets"))).toBe(false);
  }
});

it.each([
  { date: "2027-01-03", endDate: "2027-01-04", ticketId: "2007037625566" },
  { date: "2027-01-10", endDate: "2027-01-11", ticketId: "2007037626569" },
])("offers the separately listed $date Sugar Mouse jam with the correct date link", ({ date, endDate, ticketId }) => {
  const request = {
    at: date + "T16:12", origin: astorPlace, windowMinutes: 90, company: "family", youngestAge: 10, firmReturn: true,
  };
  const [pick] = music(request);
  expect(pick).toMatchObject({
    placeName: "Sugar Mouse", name: expect.stringContaining("NY Blues Rockets"), status: "check_first",
    price: { kind: "free", evidence: "published" }, ageLimit: null,
    event: { startsAt: date + "T21:30:00.000Z", endsAt: endDate + "T00:30:00.000Z", lateEntry: null },
    actions: { websiteUrl: expect.stringContaining(ticketId) }, timing: { usefulMinutes: 65 },
  });
  expect(pick?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");
  expect(pick?.copy.sentence).toContain("Online RSVP closes at 3:30pm");
  expect(pick?.copy.sentence).toContain("check door entry before leaving");
  for (const change of [{ at: date + "T16:28" }, { at: "2027-01-17T16:12" }]) {
    expect(music({ ...request, ...change }).some(item => item.name.includes("NY Blues Rockets"))).toBe(false);
  }
});

it.each([
  {
    at: "2026-12-26T21:20", origin: delancey, windowMinutes: 240, maxCents: 2000,
    placeName: "Sugar Mouse", artist: "ZenHow",
    startsAt: "2026-12-27T03:00:00.000Z", endsAt: "2026-12-27T06:00:00.000Z",
    tooLateToLeave: "2026-12-26T21:45", otherDate: "2027-01-25T21:20",
  },
  {
    at: "2027-01-02T21:25", origin: astorPlace, windowMinutes: 285, maxCents: 2500,
    placeName: "Sugar Mouse", artist: "Deadlicious",
    startsAt: "2027-01-03T03:30:00.000Z", endsAt: "2027-01-03T07:00:00.000Z",
    tooLateToLeave: "2027-01-02T22:25", otherDate: "2027-01-03T21:25",
  },
])("offers $artist for a Saturday music search without promising admission", ({
  at, origin, windowMinutes, maxCents, placeName, artist, startsAt, endsAt, tooLateToLeave, otherDate,
}) => {
  const here = (item: { placeName: string; name: string }) => item.placeName === placeName && item.name.includes(artist);
  const request = { at, origin, windowMinutes, maxCents };
  const gig = music(request)[0];
  expect(gig).toMatchObject({
    placeName, name: expect.stringContaining(artist),
    status: "check_first", ageLimit: { minAge: 21 }, price: { kind: "free", evidence: "published" },
    event: { startsAt, endsAt, lateEntry: null },
  });
  expect(gig?.copy.sentence).toContain("Free entry");
  expect(gig?.copy.sentence).toContain("drink minimum");
  expect(gig?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");
  expect(music({ ...request, youngestAge: 29, maxCents: 0, company: "alone" }).some(here)).toBe(true);
  expect(music({ ...request, youngestAge: 20 }).some(here)).toBe(false);
  expect(music({ ...request, windowMinutes: 120 }).some(here)).toBe(false);
  expect(music({ ...request, at: tooLateToLeave }).some(here)).toBe(false);
  expect(music({ ...request, at: otherDate }).some(here)).toBe(false);
});

it.each([
  {
    at: "2026-12-31T20:45", origin: peckSlip, windowMinutes: 120, maxCents: 1500, company: "date",
    placeName: "Peck Slip Social", artist: "Sugar and the Highs", cost: "No cover for the 9pm band",
    startsAt: "2027-01-01T02:00:00.000Z", endsAt: "2027-01-01T04:59:00.000Z",
    finishBy: "2027-01-01T03:37:00.000Z", usefulMinutes: 97,
    tooLateToLeave: "2026-12-31T21:06", otherDate: "2026-12-30T20:45",
  },
  {
    at: "2027-01-01T21:45", origin: delancey, windowMinutes: 115, maxCents: 1500, company: "date",
    placeName: "Sour Mouse", artist: "Star69", cost: "Free entry for the 10pm cover band",
    startsAt: "2027-01-02T03:00:00.000Z", endsAt: "2027-01-02T06:00:00.000Z",
    finishBy: "2027-01-02T04:34:00.000Z", usefulMinutes: 94,
    tooLateToLeave: "2027-01-01T22:06", otherDate: "2027-01-08T21:45",
  },
  {
    at: "2027-01-02T21:40", origin: delancey, windowMinutes: 115, maxCents: 0, company: "friends",
    placeName: "Sour Mouse", artist: "Scaries", cost: "Free entry to listen, $5 to request a song",
    startsAt: "2027-01-03T03:00:00.000Z", endsAt: "2027-01-03T06:00:00.000Z",
    finishBy: "2027-01-03T04:29:00.000Z", usefulMinutes: 89,
    tooLateToLeave: "2027-01-02T22:06", otherDate: "2027-01-03T21:40",
  },
  {
    at: "2027-01-04T20:14", origin: delancey, windowMinutes: 110, maxCents: 0, company: "alone",
    placeName: "Sour Mouse", artist: "Jazz in the Basement", cost: "No cover for the 8:30pm house set",
    startsAt: "2027-01-05T01:30:00.000Z", endsAt: "2027-01-05T04:30:00.000Z",
    finishBy: "2027-01-05T02:58:00.000Z", usefulMinutes: 88,
    tooLateToLeave: "2027-01-04T21:32", otherDate: "2027-01-11T20:14",
  },
])("fits a shorter visit with $artist without confirming late admission", ({
  at, origin, windowMinutes, maxCents, company, placeName, artist, cost, startsAt, endsAt, finishBy, usefulMinutes,
  tooLateToLeave, otherDate,
}) => {
  const request = { at, origin, windowMinutes, maxCents, company, youngestAge: 25, firmReturn: true };
  const gig = music(request)[0];
  expect(gig).toMatchObject({
    placeName, name: expect.stringContaining(artist), status: "check_first",
    price: { kind: "free", evidence: "published" },
    event: { startsAt, endsAt, lateEntry: null },
    timing: { finishBy, usefulMinutes },
  });
  expect(gig?.copy.sentence).toContain(cost);
  expect(gig?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");
  for (const change of [{ windowMinutes: 60 }, { youngestAge: 19 }, { at: tooLateToLeave }, { at: otherDate }]) {
    expect(music({ ...request, ...change }).some(item => item.name.includes(artist))).toBe(false);
  }
});

it.each([
  { date: "2026-12-30", utcDate: "2026-12-31", ticketId: "2006876714276" },
  { date: "2027-01-06", utcDate: "2027-01-07", ticketId: "2006889875642" },
])("fits the dated Russ Nolan quartet at Sour Mouse on $date", ({ date, utcDate, ticketId }) => {
  const request = { at: date + "T19:42", windowMinutes: 95, company: "alone", youngestAge: 26, firmReturn: true };
  const [pick] = music(request);
  expect(pick).toMatchObject({
    name: expect.stringContaining("Russ Nolan"), placeName: "Sour Mouse", status: "check_first",
    ageLimit: { minAge: 21 }, price: { kind: "free", evidence: "published" },
    event: { startsAt: utcDate + "T01:00:00.000Z", endsAt: utcDate + "T04:00:00.000Z", lateEntry: null },
    actions: { websiteUrl: expect.stringContaining(ticketId) },
    timing: { usefulMinutes: 71, finishBy: utcDate + "T02:11:00.000Z" },
  });
  expect(pick?.copy.sentence).toContain("Online RSVP closes at 7pm");
  expect(pick?.copy.sentence).toContain("Check door entry without an RSVP");
  expect(pick?.copy.sentence).toContain(date === "2026-12-30" ? "Artist lists $5 to participate" : "Ask about any drink minimum");
  expect(pick?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNKNOWN");
  for (const change of [
    { company: "friends", youngestAge: 20 }, { at: date + "T20:01" },
    { windowMinutes: 50 }, { at: "2027-01-07T19:42" },
  ]) {
    expect(music({ ...request, ...change }).some(item => item.name.includes("Russ Nolan"))).toBe(false);
  }
});
