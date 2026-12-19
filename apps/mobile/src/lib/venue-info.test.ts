import { describe, expect, it } from "vitest";
import { places, scenarios } from "@outrn/contracts/fixtures";
import { outingStatus } from "./outing";
import { readableHours, venueActions } from "./venue-info";

const response = scenarios.find((s) => s.id === "afternoon")!.pages[0]!;
const item = response.items[0]!;
const place = places[item.placeId]!;

describe("venue information", () => {
  it("keeps overnight hours and unparsed holiday exceptions intact", () => {
    expect(readableHours("Fr-Sa 11:00-02:30; Su off; 2026 Dec 25 unknown"))
      .toBe("Fri–Sat  11 AM – 2:30 AM\nSun  Closed\n2026 Dec 25 unknown");
    expect(readableHours("24/7")).toBe("Open 24 hours daily");
  });
  it("shows one menu action, a phone and an official social link without unsafe or repeated URLs", () => {
    const url = "https://venue.example.com/menu";
    const actions = venueActions({ ...place, contact: { websiteUrl: url, phone: "914-555-0199" },
      actions: { ...place.actions, links: [
        { kind: "menu", label: "Menu", url },
        { kind: "instagram", label: "Instagram", url: "https://www.instagram.com/venue/" },
        { kind: "other", label: "Bad", url: "javascript:void(0)" },
      ] } });
    expect(actions.map((a) => a.label)).toEqual(["View menu", "Call 914-555-0199", "Instagram"]);
  });
  it("blocks a check-first outing on a fresh closure but respects a planned time", () => {
    const check = { ...item, kind: "venue" as const, status: "check_first" as const };
    const closed = { ...place, hoursNow: { ...place.hoursNow, state: "closed" as const } };
    expect(outingStatus(check, response, closed)).toBe("Closed now");
    expect(outingStatus(check, { ...response, request: { ...response.request, atIsExplicit: true } }, closed)).toBe("Check first");
  });
});
