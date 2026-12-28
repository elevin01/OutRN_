import { expect, it } from "vitest";
import { RecommendationResponse, type RecommendationRequest } from "@outrn/contracts";
import { handler, search } from "../../../deploy/beta/api.mjs";
import { readPolicies } from "../../../deploy/beta/policies.mjs";

const policies = new Map(readPolicies());
const name = "Vanessa's Dumpling House";

function fromEssex(slot: string, maxCents = 1000, company = "alone") {
  return RecommendationResponse.parse(search({
    areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, company, youngestAge: company === "family" ? 8 : 23,
    mood: "food", taste: [{ interest: "food", weight: 1 }], windowMinutes: 75,
    budget: maxCents ? { kind: "max", maxCents, currency: "USD" } : { kind: "free" },
  }, new Date(`2026-12-${slot}:00-05:00`), [], policies, false)).items;
}

it.each(["21T17:30", "27T11:30", "30T17:30"])("shows a short Eldridge counter stop at %s without promising the delivery price", slot => {
  const item = fromEssex(slot).slice(0, 3).find(i => i.name === name)!;
  expect(item).toMatchObject({
    status: "check_first", price: { kind: "unknown" }, actions: { phone: "+1 212-625-8008" },
    timing: { travel: { mode: "walk" }, visit: { style: "counter", isEstimate: true } },
  });
  expect(item.copy.sentence).toContain("eight chive and pork dumplings ($6.50 on Uber Eats before tax)");
  expect(item.copy.sentence).toContain("check the line and counter price");
  expect(item.caveats.some(c => c.code === "PRICE_UNKNOWN")).toBe(true);
  expect(item.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
});

it("drops the specific order below its quoted amount and never counts the stop as free", () => {
  expect(fromEssex("27T11:30", 649).find(i => i.name === name)!.copy.sentence).not.toMatch(/dumplings|\$6\.50/i);
  expect(fromEssex("27T11:30", 0).some(i => i.name === name)).toBe(false);
});

it.each(["21T20:45", "24T17:30", "25T17:30", "31T17:30"])("omits a too-late, holiday or expired stop at %s", slot => {
  expect(fromEssex(slot).some(i => i.name === name)).toBe(false);
});

it.each([
  ["date", "two orders of eight", "$13"],
  ["friends", "chive or cabbage", "$6.50"],
  ["family", "cabbage and pork", "$6.50"],
])("adapts the order for %s at the per-person limit", (company, order, quote) => {
  const item = fromEssex("27T11:30", 650, company).find(i => i.name === name)!;
  expect(item.copy.sentence).toContain(order);
  expect(item.copy.sentence).toContain(quote + " on Uber Eats before tax");
  expect(item.status).toBe("check_first");
});

async function januaryPage(at: string, options: Partial<RecommendationRequest> = {}) {
  const now = new Date(`${at}:00-05:00`);
  const serve = handler(policies, async () => [], () => now);
  const response = await serve(new Request("https://example.test/v1/recommendations", {
    method: "POST",
    body: JSON.stringify({
      areaId: "les", origin: { lat: 40.7185, lon: -73.988 }, travelMode: "walk",
      company: "alone", youngestAge: 23, mood: "food", taste: [{ interest: "food", weight: 1 }],
      budget: { kind: "max", maxCents: 1000, currency: "USD" }, windowMinutes: 75,
      backBy: new Date(+now + 75 * 60_000).toISOString(), ...options,
    } satisfies RecommendationRequest),
  }));
  expect(response.status).toBe(200);
  return RecommendationResponse.parse(await response.json()).items;
}

it("restores a specific January counter stop with the counter price and wait to check", async () => {
  const item = (await januaryPage("2027-01-02T17:30")).slice(0, 3).find(i => i.name === name);
  expect(item).toMatchObject({
    status: "check_first", price: { kind: "unknown" },
    timing: { closesAt: "2027-01-03T02:00:00.000Z" },
  });
  expect(item?.copy.sentence).toContain("eight chive and pork dumplings ($6.50 on Uber Eats before tax)");
  expect(item?.copy.sentence).toContain("check the line and counter price");
  expect(item?.reasons.some(r => r.code === "FITS_BUDGET")).toBe(false);
  const family = await januaryPage("2027-01-05T12:30", { company: "family", youngestAge: 8 });
  expect(family.find(i => i.name === name)?.copy.sentence).toContain("eight cabbage and pork dumplings");
});

it("keeps the holiday gap, closing time, budget limit and review cutoff", async () => {
  for (const at of ["2026-12-31T17:30", "2027-01-01T17:30", "2027-01-05T20:45", "2027-01-11T17:30"]) {
    expect((await januaryPage(at)).some(i => i.name === name), at).toBe(false);
  }
  const low = await januaryPage("2027-01-02T17:30", { budget: { kind: "max", maxCents: 649, currency: "USD" } });
  expect(low.find(i => i.name === name)?.copy.sentence ?? "").not.toContain("$6.50");
  const free = await januaryPage("2027-01-02T17:30", { budget: { kind: "free" } });
  expect(free.some(i => i.name === name)).toBe(false);
});
