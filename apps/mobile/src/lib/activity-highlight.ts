import type { RecommendationItem } from "@outrn/contracts";
import { clock, nowFacts } from "./presentation";

const key = (text: string) => text.trim().toLowerCase().replace(/[.!?]+$/, "");

/** An editorial suggestion, separate from the venue’s hours, availability and admission. */
export function outingIdea(item?: RecommendationItem): string | undefined {
  if (item?.kind !== "venue") return;
  const text = item.reasons.find((r) => r.code === "OUTING_IDEA" && !r.required)?.text.trim();
  return text ? `OutRN idea · ${text}` : undefined;
}

/** One detail about the outing, leaving travel, price, conditions and warnings in their own rows. */
export function activityHighlight(
  item: RecommendationItem,
  timezone: string,
  now = Date.now(),
): string | undefined {
  if (item.kind === "event") {
    const venue = key(item.name) === key(item.placeName) ? "" : item.placeName;
    if (!item.event) return venue || undefined;
    const { startsAt } = item.event;
    const time = clock(startsAt, timezone);
    // The scheduled start says nothing about late admission or whether the show is still on.
    const when = Date.parse(startsAt) <= now ? `Started at ${time}` : time;
    return venue ? `${when} · ${venue}` : when;
  }

  const shown = new Set([
    item.name,
    item.category.label,
    ...nowFacts(item),
    ...item.caveats.map((note) => note.text),
    ...item.reasons.filter((note) => note.required).map((note) => note.text),
  ].map(key));
  const distinct = (text?: string) => !!text?.trim() && !shown.has(key(text));
  const reasons = item.reasons.filter((r) => !r.required && distinct(r.text));
  const reason = (code: string) => reasons.find((r) => r.code === code)?.text;
  // Use the supplied sunset step when the plan includes the actual time.
  const sunset = reason("SUNSET_WINDOW");
  const sunsetTime = sunset && item.plan.find((step) => step.kind === "sunset")?.text;
  const subtype = item.subtype?.label;
  const highlight = [
    reason("WAIT_FOR_OPENING"),
    reason("OUTING_IDEA") && outingIdea(item),
    sunsetTime,
    reason("DESTINATION"),
    reason("HAPPY_HOUR"),
    sunset,
    subtype && !key(item.name).includes(key(subtype)) ? subtype : undefined,
    reason("KIDS_AREA"),
    reason("OUTDOOR_SEATING"),
    reason("CLOSES_SOON"),
    reason("ACCESSIBLE_RESTROOM"),
    reason("HIGH_CHAIRS"),
    reason("CHANGING_TABLE"),
    reason("LIKELY_OPEN"),
    reason("LANDMARK"),
    reason("TASTE_MATCH"),
  ].find(distinct)?.trim();
  return highlight && highlight.charAt(0).toUpperCase() + highlight.slice(1);
}
