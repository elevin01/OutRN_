import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
function golf(time: string, youngestAge?: number, company = "alone", windowMinutes = 90, date = "2026-12-26") {
  const now = new Date(`${date}T${time}:00-05:00`);
  const page = RecommendationResponse.parse(search({
    areaId: "yonkers", origin: { lat: 40.965, lon: -73.856 }, travelMode: "walk",
    company, youngestAge, mood: "active", windowMinutes, budget: { kind: "max", maxCents: 3000, currency: "USD" },
  }, now, [], policies, false));
  return page.items.find(i => i.name === "Monster Mini Golf Yonkers");
}

it("offers the January course on regular days without filling the holiday gap", () => {
  const family = (date: string) => golf("14:00", 8, "family", 90, date);
  expect(family("2027-01-02")).toMatchObject({
    status: "ready",
    price: { kind: "paid", minCents: 1600 },
    timing: { closesAt: "2027-01-03T03:00:00.000Z", visit: { typicalMinutes: 60 } },
  });
  expect(family("2027-01-10")?.timing.closesAt).toBe("2027-01-11T01:00:00.000Z");
  for (const day of ["2026-12-31", "2027-01-01", "2027-01-11"]) {
    expect(family(day)).toBeUndefined();
  }
});

it("does not send a solo teen for a round that needs a guardian before it can finish", () => {
  expect(golf("20:40", 16)).toBeUndefined();
  expect(golf("21:00", 15)).toBeUndefined();
  for (const age of [17, 20, 21]) expect(golf("20:40", age)?.status).toBe("ready");
});

it("keeps the earlier solo round and labels the guardian deadline separately from closing", () => {
  const item = golf("19:45", 16)!;
  expect(item.status).toBe("ready");
  expect(item.timing.finishBy).toBe("2026-12-27T02:00:00.000Z");
  expect(item.timing.closesAt).not.toBe(item.timing.finishBy);
  expect(item.plan.at(-1)!.text).toMatch(/guardian/i);
  expect(item.plan.at(-1)!.text).not.toMatch(/21\+|closes/);
});

it.each([["friends", 16], ["family", 8], ["family", undefined], ["alone", undefined]] as const)(
  "asks about a parent or legal guardian for %s with age %s only when the visit can run past nine", (company, age) => {
    const late = golf("20:40", age, company)!;
    expect(late.status).toBe("check_first");
    expect(late.caveats.find(c => c.code === "ADMISSION_UNCONFIRMED")?.text).toMatch(/under 17.*parent or legal guardian.*9/i);
    const early = golf("18:00", age, company)!;
    expect(early.caveats.some(c => c.text.includes("guardian"))).toBe(false);
  },
);
