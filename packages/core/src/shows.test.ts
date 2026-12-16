import { describe, expect, it } from "vitest";
import { CANCELLED_LABEL, SOLD_OUT_LABEL, withoutStatusLabel } from "./shows.js";

describe("status labels on event titles", () => {
  it("strips a label at either edge and leaves a mention inside the title", () => {
    expect(withoutStatusLabel("Cancelled: Movie Night")).toBe("Movie Night");
    expect(withoutStatusLabel("Comedy Night (Cancelled)")).toBe("Comedy Night");
    expect(withoutStatusLabel("Jazz Trio - Sold Out")).toBe("Jazz Trio");
    expect(withoutStatusLabel("SOLD OUT! Winter Quartet")).toBe("Winter Quartet");
    expect(withoutStatusLabel("POSTPONED: Sunday trio")).toBe("Sunday trio");
    expect(withoutStatusLabel("Sunday trio (Moved online)")).toBe("Sunday trio");
    expect(withoutStatusLabel("Sold Out Shows Live")).toBe("Sold Out Shows Live");
    expect(withoutStatusLabel("Cancelled")).toBe("Cancelled");
    expect(CANCELLED_LABEL.test("The Night We Cancelled Christmas")).toBe(false);
    expect(SOLD_OUT_LABEL.test("How We Sold Out Carnegie Hall")).toBe(false);
  });
});
