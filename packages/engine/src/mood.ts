import { interestsOf, isInterest, type Interest, type InterestStrengths } from "@outrn/core";
import { isActive } from "./active.js";
import { subtypeOf } from "./daypart.js";
import type { Candidate, Mood } from "./types.js";

/** Primary interests for each search. Active also requires physical participation. */
export const MOOD_INTERESTS: Readonly<Record<Mood, readonly Interest[]>> = {
  relaxed: ["cafes", "outdoors", "books", "markets"],
  active: ["outdoors", "games", "sports"],
  food: ["food", "cafes"],
  culture: ["art", "museums", "theatre", "film", "live_music", "comedy"],
};

/**
 * What an option is, by interest. An event's own kinds (event_kind: how its source classifies it,
 * "MusicEvent" is live music) count in full alongside what its title says and half its place.
 */
export function candidateInterests(c: Candidate, includeHost = true): InterestStrengths {
  const eventOnly = !includeHost && c.kind === "occurrence";
  const kinds = c.kind === "occurrence" ? (c.facts.event_kind?.value as { interests?: unknown } | undefined)?.interests : undefined;
  return interestsOf({
    category: eventOnly ? "event_site" : c.category,
    subtype: eventOnly ? null : subtypeOf(c),
    title: c.kind === "occurrence" ? (c.occurrence?.title ?? c.name) : null,
    kinds: Array.isArray(kinds) ? kinds.filter((k): k is Interest => typeof k === "string" && isInterest(k)) : [],
  });
}

/** Decide eligibility independently of saved tastes. A secondary association
 * (a bookstore also offers shopping) or an event's host is insufficient. */
export function matchesMood(c: Candidate, mood: Mood): boolean {
  if (mood === "active") return isActive(c);
  const interests = candidateInterests(c, false);
  return MOOD_INTERESTS[mood].some((interest) => interests[interest] === 1);
}
