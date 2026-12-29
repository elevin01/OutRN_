import { expect, it } from "vitest";
import { RecommendationResponse } from "@outrn/contracts";
import { handler } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const title = "Make a book from recycled paper at Riverfront Library";

async function art({
  at = "2027-01-06T17:20", company = "alone", youngestAge = 25, minutes = 180,
} = {}) {
  const now = new Date(at + ":00-05:00");
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "yonkers", origin: { lat: 40.935, lon: -73.899 }, travelMode: "walk",
      windowMinutes: minutes, backBy: new Date(+now + minutes * 60_000).toISOString(),
      company, youngestAge, taste: [{ interest: "art", weight: 1 }], budget: { kind: "free" },
    }),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items.slice(0, 3).find(item => item.name === title);
}

it("offers free after-work bookmaking with a registration check to nearby adults", async () => {
  for (const company of ["alone", "date", "friends"]) {
    const item = await art({ company, youngestAge: 19 });
    expect(item).toMatchObject({
      placeName: "Riverfront Library", status: "check_first", price: { kind: "free" },
      ageLimit: { minAge: 19, evidence: "published" },
      event: { startsAt: "2027-01-06T23:00:00.000Z", endsAt: "2027-01-07T00:45:00.000Z", lateEntry: false },
      actions: { websiteUrl: "https://www.ypl.org/event/books-books-books-once-month-bookmaking-118572" },
    });
    expect(item?.caveats.map(caveat => caveat.code)).toContain("ADMISSION_UNCONFIRMED");
    expect(item?.copy.sentence).toContain("Check registration before leaving.");
  }
});

it("keeps age, arrival, return and date controls clear", async () => {
  for (const options of [
    { youngestAge: 18 }, { company: "family", youngestAge: 13 }, { minutes: 135 },
    { at: "2027-01-06T17:59" }, { at: "2027-01-05T17:20" }, { at: "2027-01-07T17:20" },
  ]) expect(await art(options), JSON.stringify(options)).toBeUndefined();
});
