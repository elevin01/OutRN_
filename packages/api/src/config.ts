import { MAX_WINDOW_MINUTES, type AreasResponse, type Option } from "@outrn/contracts";
import { CATEGORIES, CUISINE_FILTERS, DIETS, FEATURES, INTERESTS } from "@outrn/core";
import type { Company, Mood } from "@outrn/engine";

/**
 * What a request may ask for, with default labels. The search form is built from these (via
 * GET /v1/areas), so adding a mood or category here needs no UI change.
 */

export const PAGE_SIZE = 3;

/** How long a search's pages stay valid. Its plans assume leaving around `asOf`; after this they are stale. */
export const SNAPSHOT_TTL_MINUTES = 20;

/** Snapshots are deleted this long after they expire (until then an expired cursor can still restart). */
export const SNAPSHOT_RETENTION_HOURS = 24;

export const DEFAULT_AREA_ID = "les";

/** Labels a category's id does not spell out. */
const CATEGORY_LABELS: Readonly<Record<string, string>> = { event_site: "Happening" };

export function labelOf(id: string): string {
  const own = Object.hasOwn(CATEGORY_LABELS, id) ? CATEGORY_LABELS[id] : undefined;
  if (own) return own;
  const t = id.replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export const MOODS: Record<Mood, string> = { relaxed: "Relaxed", active: "Active", food: "Food", culture: "Culture" };
export const COMPANIES: Record<Company, string> = { alone: "Just me", date: "Date", friends: "Friends", family: "Family" };
// A pop-up's site is no kind of place to ask for: its events show in any search they fit.
export const REQUESTABLE_CATEGORIES = CATEGORIES.filter((c) => c !== "other" && c !== "event_site");

const options = (labels: Record<string, string>): Option[] => Object.entries(labels).map(([id, label]) => ({ id, label }));

export const FILTERS: AreasResponse["filters"] = {
  windows: Array.from({ length: MAX_WINDOW_MINUTES / 60 }, (_, i) => ({
    minutes: (i + 1) * 60,
    label: i === 0 ? "1 hour" : `${i + 1} hours`,
  })),
  defaultWindowMinutes: 180,
  travelModes: [
    { id: "walk", label: "Walk" },
    { id: "transit", label: "Transit" },
    { id: "drive", label: "Drive" },
  ],
  budgets: [
    { id: "any", label: "Any", budget: { kind: "any" } },
    { id: "free", label: "Free", budget: { kind: "free" } },
    { id: "max_2500", label: "Up to $25", budget: { kind: "max", maxCents: 2500, currency: "USD" } },
    { id: "max_5000", label: "Up to $50", budget: { kind: "max", maxCents: 5000, currency: "USD" } },
  ],
  moods: options(MOODS),
  companies: options(COMPANIES),
  categories: REQUESTABLE_CATEGORIES.map((id) => ({ id, label: labelOf(id) })),
  cuisines: Object.entries(CUISINE_FILTERS).map(([id, c]) => ({ id, label: c.label })),
  diets: options(DIETS),
  features: options(FEATURES),
  interests: options(INTERESTS),
};

export const LIMITS: AreasResponse["limits"] = {
  windowMinutes: { min: 30, max: MAX_WINDOW_MINUTES },
  youngestAge: { min: 0, max: 120 },
  maxCategories: 5,
  maxCuisines: 5,
  maxDiets: 5,
  maxFeatures: 3,
  maxTaste: 32,
  pageSize: PAGE_SIZE,
};
