/** Only presentation metadata from the public contract. No venue or availability inference. */
export type PhotoSubject = {
  name?: string;
  kind?: "venue" | "event";
  category: { id: string };
  subtype?: { id: string } | null;
  interests?: readonly string[];
};

const subtypeSubjects: Readonly<Record<string, string>> = {
  golf_simulator: "golf_simulator", board_games: "board_games", table_tennis: "table_tennis",
  karaoke: "karaoke", karaoke_box: "karaoke", escape_game: "escape_game", jewelry_design: "jewelry_design",
  pottery_painting: "pottery", plaster_painting: "painting", art_cafe: "painting",
  candle_making: "candle_making", archery: "archery", miniature_golf: "miniature_golf",
  climbing: "climbing", bouldering: "climbing", billiards: "billiards",
  bowling_bar: "bowling", arcade_bar: "arcade", ice_rink: "ice_skating",
  ice_skating: "ice_skating", virtual_reality: "virtual_reality",
  pickleball: "pickleball", photo_booth: "photo_booth", comedy_bar: "comedy", comedy_club: "comedy",
  public_art: "public_art", installation_art: "gallery", holiday_lights: "holiday_lights",
};

const own = (table: Readonly<Record<string, string>>, key: string) =>
  Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;

/** Prefer what the event is about, even when the host is a library, bar or event site. */
export function photoSubject(subject: PhotoSubject): string {
  const { name = "", category, subtype, kind, interests = [] } = subject;
  const is = (id: string) => interests.includes(id);
  if (kind === "event") {
    if (is("film") || category.id === "cinema") return "cinema";
    if (is("art") && /\b(?:pottery|ceramics?|clay)\b/i.test(name)) return "pottery";
    if (is("art") && /\b(?:candle[- ]making|make candles?)\b/i.test(name)) return "candle_making";
    if (is("sports") && /\b(?:skate|skating)\b.*\bsynthetic rink\b/i.test(name)) return "skating";
    if (is("sports") && /\b(?:ice[- ]skat(?:e|ing)|ice rink)\b/i.test(name)) return "ice_skating";
    if (/\b(?:holiday lights|Christmas lights|tree lighting|walk-through tree)\b/i.test(name)) return "holiday_lights";
    if (is("live_music")) return /\bjazz\b/i.test(name) ? "jazz" : "live_music";
    if (is("comedy")) return "comedy";
    if (is("theatre")) return "theatre";
    if (is("art")) return /\b(?:paint|painting|crafts?|workshop|draw)\b/i.test(name) ? "painting" : "gallery";
    if (is("books")) return "library";
    if (is("markets")) return "market";
    if (is("festivals")) return "event_site";
    if (is("outdoors")) return "park";
    if (/\byoga\b/i.test(name) && is("sports")) return "yoga";
    if (/\bzumba\b/i.test(name) && is("sports")) return /\b(?:kids|children|child)\b/i.test(name) ? "kids_dance" : "dance_fitness";
    if (/\bpickleball\b/i.test(name) && is("sports")) return "pickleball";
    if (/\bkaraoke\b/i.test(name)) return "karaoke";
    if (/\b(?:board games?|chess|trivia)\b/i.test(name) && is("games")) return "board_games";
    // A sport, game or uncategorized event could be anything. Avoid an unrelated host photo.
    return "";
  }
  const specific = own(subtypeSubjects, subtype?.id ?? "");
  if (specific) return specific;
  if (category.id === "dessert" && /\b(?:gelat(?:o|eria)|ice cream|frozen yogurt|scoop)\b/i.test(name)) return "ice_cream";
  if (category.id === "dessert" && /\bcr[eê]pes?\b/i.test(name)) return "crepe";
  return category.id;
}

export function preferIllustration(subject: PhotoSubject): boolean {
  return subject.kind === "event" || subject.subtype?.id === "public_art" || subject.subtype?.id === "holiday_lights";
}

/** Assign a different lead illustration to each card whenever its relevant pool has one.
 * In response order, favor earlier cards' preferred pictures. Try reassigning a flexible
 * earlier card only if a later card has no unused illustration at all.
 */
export function distinctLeads<T>(
  pools: readonly { id: string; photos: readonly T[] }[],
  keyOf: (photo: T) => string,
): Map<string, readonly T[]> {
  const choices: (T | undefined)[] = [];
  const taken = new Map<string, number>();
  function assign(index: number, seen: Set<string>): boolean {
    const pool = pools[index]!.photos;
    for (const photo of pool) {
      const key = keyOf(photo);
      if (seen.has(key) || taken.has(key)) continue;
      const old = choices[index];
      if (old !== undefined) taken.delete(keyOf(old));
      choices[index] = photo;
      taken.set(key, index);
      return true;
    }
    for (const photo of pool) {
      const key = keyOf(photo);
      if (seen.has(key)) continue;
      seen.add(key);
      const other = taken.get(key);
      if (other !== undefined && other !== index && assign(other, seen)) {
        const old = choices[index];
        if (old !== undefined) taken.delete(keyOf(old));
        choices[index] = photo;
        taken.set(key, index);
        return true;
      }
    }
    return false;
  }
  pools.forEach((_, index) => assign(index, new Set()));
  return new Map(pools.map(({ id, photos }, index) => {
    const lead = choices[index];
    // If all relevant images have been used, keep the other normal fallbacks
    // (aerial or artwork) rather than repeat or substitute an unrelated photo.
    return [id, lead !== undefined ? [lead, ...photos.filter(p => keyOf(p) !== keyOf(lead))] : []];
  }));
}
