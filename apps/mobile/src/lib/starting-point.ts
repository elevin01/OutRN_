import type {
  AreasResponse,
  LatLon,
  RecommendationRequest,
} from "@outrn/contracts";
import { nearestArea } from "./onboarding";

/** Change only the starting point. The API still decides whether a device fix is in range. */
export function startingPointQuery(
  areas: AreasResponse,
  query: RecommendationRequest | undefined,
  point: string | LatLon,
): RecommendationRequest | undefined {
  const area =
    typeof point === "string"
      ? areas.areas.find((entry) => entry.id === point)
      : nearestArea(areas.areas, point);
  if (!area) return undefined;
  // A manual choice must drop even a fix from the very same area.
  const { origin: _oldOrigin, ...plan } = query ?? {};
  return {
    ...plan,
    areaId: area.id,
    windowMinutes: query?.windowMinutes ?? areas.filters.defaultWindowMinutes,
    travelMode: query?.travelMode ?? area.defaultTravelMode,
    ...(typeof point === "string" ? {} : { origin: point }),
  };
}
