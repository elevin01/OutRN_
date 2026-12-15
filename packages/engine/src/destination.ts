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

/**
 * The farthest this candidate may be, one way: the request's own limit when it sets one, else a
 * destination's for the window (destinationMaxTravel), else the mode's everyday limit.
 */
export function maxTravelFor(c: Candidate, ctx: RequestContext): number {
  if (ctx.maxTravelMinutes) return ctx.maxTravelMinutes;
  if (!destinationOf(c)) return DEFAULT_MAX_TRAVEL_MINUTES[ctx.mode];
  return destinationMaxTravel(ctx.mode, ctx.endAt ? minutesBetween(ctx.now, ctx.endAt) : (ctx.windowMinutes ?? 180));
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
