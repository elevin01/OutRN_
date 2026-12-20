import { DEFAULT_MAX_TRAVEL_MINUTES, destinationMaxTravel, isDestinationKind, minutesBetween, WALK_DESTINATIONS, type DestinationKind } from "@outrn/core";
import { subtypeOf } from "./daypart.js";
import type { Candidate, RequestContext } from "./types.js";

/** A public exterior seen from the sidewalk. A gallery or studio still needs its own hours. */
export function isStreetArt(c: Candidate): boolean {
  return c.kind === "venue" && c.category === "viewpoint" && c.facts.subtype?.evidenceClass === "published"
    && !c.facts.subtype.conflict && subtypeOf(c) === "public_art";
}

/** What makes a place a destination, when it is one (its destination fact, see ingestDestinations). */
export interface DestinationView {
  kind: DestinationKind;
  /** Why it is worth the trip, in a line, lower case; null when only its kind is known. */
  note: string | null;
}

export function destinationOf(c: Candidate): DestinationView | null {
  const v = c.facts.destination?.value as { kind?: unknown; note?: unknown } | undefined;
  return v && isDestinationKind(v.kind) ? { kind: v.kind, note: typeof v.note === "string" ? v.note : null } : null;
}

/** The activity advertised for the visit, independent of the type of building. */
export function recreationKind(c: Candidate): string | null {
  if (c.kind !== "venue") return null;
  const subtype = subtypeOf(c);
  if (c.category === "bowling" || (c.category === "bar" && subtype === "bowling_bar")) return "bowling";
  if (c.category === "bar") {
    if (subtype === "billiards" || subtype === "karaoke") return subtype;
    return subtype === "arcade_bar" ? "arcade" : null;
  }
  if (c.category === "arcade") return subtype ?? "arcade";
  if (c.category === "activity" && subtype && subtype !== "casino") return subtype;
  return null;
}

/** A long drive needs a scheduled event or a specific activity with published hours.
 * Leave ordinary stops, short windows and user-supplied limits alone. */
export function maxTravelFor(c: Candidate, ctx: RequestContext): number {
  if (ctx.maxTravelMinutes !== undefined) return ctx.maxTravelMinutes;
  const window = ctx.endAt ? minutesBetween(ctx.now, ctx.endAt) : (ctx.windowMinutes ?? 180);
  if (destinationOf(c)) return destinationMaxTravel(ctx.mode, window);
  const base = DEFAULT_MAX_TRAVEL_MINUTES[ctx.mode];
  if (ctx.mode !== "drive") return base;
  const minutes = ctx.backBy ? Math.min(window, minutesBetween(ctx.now, ctx.backBy)) : window;
  if (minutes < 150) return base;
  const { opening_hours: hours, outing_tip: tip } = c.facts;
  const session = c.kind === "occurrence" && c.occurrence?.end && c.occurrence.status === "scheduled";
  if (!session && !(tip && !tip.conflict && hours?.evidenceClass === "published" &&
      !hours.conflict && recreationKind(c))) return base;
  // At most a quarter of the available time each way, capped at 45 minutes.
  return Math.min(45, Math.floor(minutes / 4));
}

/**
 * Whether a place with no listed hours is usually open dawn to dusk: a park, and an outdoor
 * destination (a preserve, a beach, a waterfront, a lookout). Not gardens: a botanical garden keeps
 * posted hours, and a community garden opens on the days it posts. Not an estate, a zoo or an
 * amusement park: they are behind a gate, and an amusement park's rides run in season only.
 */
export function openDawnToDusk(c: Candidate): boolean {
  // A garden or estate can also be mapped as a public park. Its more
  // specific kind takes precedence over the generic park assumption.
  const d = destinationOf(c);
  if (!d) return c.category === "park";
  return d.kind !== "garden" && (WALK_DESTINATIONS.has(d.kind) || d.kind === "viewpoint");
}
