import { INTERESTS_OF_SUBTYPE, interestsOfTitle, ownValue } from "@outrn/core";
import { subtypeOf } from "./daypart.js";
import { destinationOf } from "./destination.js";
import type { Candidate } from "./types.js";

// Score the session itself. A sports tag can also mean tickets to a game,
// and the same rink may host a public skate and an exhibition.
function activeSession(c: Candidate): boolean {
  const title = (c.occurrence?.title ?? c.name).slice(0, 200);
  if (/\b(?:watch(?:ing)?|spectators?|vs|versus|exhibition|performance|show|recital|championships?|tournament|film|screening|talk|lecture)\b/i.test(title)) return false;
  if (/\b(?:hikes?|hiking|(?:trail|nature|garden|guided) walks?|kayaking|canoeing|paddle[- ]?boarding|5k|10k|fun run|yoga|zumba|pilates|tai chi)\b/i.test(title)) return true;
  if (/\b(?:skate (?:on|at|under|for)|(?:public|open|free)[- ]skat(?:e|ing)|skating session|open gym|dance (?:class|lesson)s?)\b/i.test(title)) return true;
  const tags = (c.facts.event_kind?.value as { interests?: unknown } | undefined)?.interests;
  const sport = interestsOfTitle(title).sports === 1 || (Array.isArray(tags) && tags.includes("sports"));
  return sport && /\b(?:open play|pick[- ]?up|drop[- ]in|classes|class|lessons?|clinics?|practice|workout|training|sessions?)\b/i.test(title);
}

/** Active requires evidence of physical participation, even when a place matches "games" or "outdoors". */
export function isActive(c: Candidate): boolean {
  if (c.kind === "occurrence") return activeSession(c);
  if (c.category === "bowling") return true;
  const subtype = subtypeOf(c);
  if (c.category === "bar") return subtype === "bowling_bar";
  if (c.category === "activity") {
    return subtype === "miniature_golf" || subtype === "trampoline_park" || ownValue(INTERESTS_OF_SUBTYPE, subtype)?.sports === 1;
  }
  // A specific walking route qualifies. A scenic stop or a generic park alone doesn't.
  if (c.category !== "park" && c.category !== "waterfront" && c.category !== "garden") return false;
  const tip = (c.facts.outing_tip?.value as { text?: unknown } | undefined)?.text;
  const route = /\b(?:trails?|hikes?|hiking|boardwalk|walking paths?|loop back|walking loop)\b/i;
  return route.test(destinationOf(c)?.note ?? "") || (typeof tip === "string" && route.test(tip));
}
