import type { PlaceDetails, RecommendationItem } from "@outrn/contracts";
import { safeExternalUrl } from "./presentation";

const days: Record<string, string> = {
  Mo: "Mon", Tu: "Tue", We: "Wed", Th: "Thu", Fr: "Fri", Sa: "Sat", Su: "Sun",
};

function time(value: string) {
  const [hour, minute] = value.split(":");
  const h = Number(hour) % 24;
  return String(h % 12 || 12) + (minute === "00" ? "" : ":" + minute) + (h < 12 ? " AM" : " PM");
}

/** Display common weekly hours. Never infer today's availability, or drop an exception. */
export function readableHours(raw: string) {
  if (raw === "24/7") return "Open 24 hours daily";
  const day = "(?:Mo|Tu|We|Th|Fr|Sa|Su)";
  const clock = "(?:(?:[01]\\d|2[0-3]):[0-5]\\d|24:00)";
  const rule = new RegExp("^(" + day + "(?:-" + day + ")?) (off|closed|" + clock + "-" + clock + ")$");
  return raw.split(/;\s*/).map((part) => {
    const m = rule.exec(part.trim());
    if (!m) return part;
    const label = m[1]!.split("-").map((d) => days[d]).join("–");
    const interval = m[2]!;
    return label + "  " + (interval.includes("-") ? interval.split("-").map(time).join(" – ") : "Closed");
  }).join("\n");
}

/** Prefer the latest details, retaining a booking action for a specific event. */
export function venueActions(place?: PlaceDetails, item?: RecommendationItem) {
  const phone = place?.contact.phone || item?.actions.phone;
  const site = item?.kind === "event" || item?.callToAction === "book"
    ? item.actions.websiteUrl || place?.contact.websiteUrl
    : place?.contact.websiteUrl || item?.actions.websiteUrl;
  const links = place?.actions.links ?? item?.actions.links ?? [];
  const seen = new Set<string>();
  const actions: { url: string; label: string; phone?: boolean }[] = [];
  function add(url: string | null | undefined, label: string, call = false) {
    const safe = url && safeExternalUrl(url, call);
    if (!url || !safe || seen.has(safe)) return;
    seen.add(safe);
    actions.push({ url, label, phone: call });
  }
  if (item?.callToAction === "book") add(site, "Check booking on website");
  for (const link of links) if (link.kind === "menu") add(link.url, "View menu");
  if (phone) add(phone, "Call " + phone, true);
  add(site, "Venue website");
  for (const link of links) add(link.url, link.label);
  return actions;
}
