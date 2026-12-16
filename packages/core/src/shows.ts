/**
 * A status label at an edge of an event's title ("Cancelled: Movie Night", "Jazz Trio (Sold Out)",
 * "POSTPONED: Sunday trio"), not a reference to a past sellout or to one ticket tier. Imports and the
 * loader both read it, so the same show is recognised whether or not one listing of it carries the label.
 */
export const CANCELLED_LABEL = /^\W*cancell?ed\b[)\]!:–— -]*|(?:[(\[]|[-–—:]\s*)cancell?ed[)\]!\s]*$/i;
export const CHANGED_START_LABEL = /^\W*(?:postponed|moved (?:to )?online)(?:\s*[-–—:!\])][)\]!:–— -]*|$)|(?:[(\[]|[-–—:]\s*)(?:postponed|moved (?:to )?online)[)\]!\s]*$/i;
export const SOLD_OUT_LABEL = /^\W*sold[ -]out(?:\s*[-–—:!\])][)\]!:–— -]*|$)|(?:[(\[]|[-–—:]\s*)sold[ -]out[)\]!\s]*$/i;

/** Match the same start across a plain listing and an update with a status label. */
export function withoutStatusLabel(title: string): string {
  return title.replace(CANCELLED_LABEL, "").replace(CHANGED_START_LABEL, "").replace(SOLD_OUT_LABEL, "").trim() || title;
}
