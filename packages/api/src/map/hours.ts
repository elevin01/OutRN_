import type { PlaceDetails } from "@outrn/contracts";
import type { LatLon } from "@outrn/core";
import { hoursToday } from "@outrn/engine";
import { evaluateHours, isHoursValue } from "@outrn/facts";

type HoursNow = PlaceDetails["hoursNow"];
const unknown = (): HoursNow => ({ state: "unknown", closesAt: null, opensAt: null, summary: null });

/** Project a schedule onto the place screen, never a ticket or walk-in guarantee. */
export function placeHours(hours: unknown, now: Date, tz: string, point: LatLon, guideUntil?: Date): HoursNow {
  if (!isHoursValue(hours)) return unknown();
  const ev = evaluateHours(hours, now, tz, point);
  if (ev.openNow === null) return unknown();
  if (guideUntil) {
    // A current listing can still point to a next opening beyond the reviewed dates.
    if (now >= guideUntil || ev.approximate) return unknown();
    // No next interval does not mean the venue was closed all day.
    if (!ev.openNow && (!ev.interval || ev.interval.open >= guideUntil))
      return { state: "closed", closesAt: null, opensAt: null, summary: "Closed now" };
    if (ev.openNow && ev.interval && ev.interval.close > guideUntil)
      return { state: "open", closesAt: null, opensAt: null, summary: "Open now" };
  }
  const summary = hoursToday(hours, now, tz, point);
  if (ev.always) return { state: "always_open", closesAt: null, opensAt: null, summary };
  if (ev.openNow && ev.interval) return { state: "open", closesAt: ev.closeUnconfirmed ? null : ev.interval.close.toISOString(), opensAt: null, summary };
  return { state: "closed", closesAt: null, opensAt: ev.openUnconfirmed ? null : ev.interval?.open.toISOString() ?? null, summary };
}
