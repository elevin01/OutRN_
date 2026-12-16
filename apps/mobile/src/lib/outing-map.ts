import type { LatLon } from "@outrn/contracts";

export const TILE_SIZE = 256;
const MAX_LAT = 85.05112878; // Web Mercator's northern/southern edges.

function valid({ lat, lon }: LatLon) {
  return (
    Number.isFinite(lat) && Math.abs(lat) <= MAX_LAT && Number.isFinite(lon) && Math.abs(lon) <= 180
  );
}

/** Coordinates in units of one whole map, wrapping to the world nearest the start. */
function project({ lat, lon }: LatLon, start: number) {
  const x = (lon + 180) / 360;
  return {
    x: x + Math.round(start - x),
    y: (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2,
  };
}

type Point = { x: number; y: number };

/** Fit both endpoints, leaving space for controls and attribution. */
export function outingMapFrame(
  width: number,
  height: number,
  origin: LatLon,
  destination: LatLon,
  topInset = 0,
) {
  const mapHeight = height - topInset;
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(topInset) ||
    topInset < 0 ||
    width < 120 ||
    mapHeight < 160 ||
    width > 4096 ||
    height > 4096 ||
    !valid(origin) ||
    !valid(destination)
  )
    return null;

  const start = (origin.lon + 180) / 360;
  const from = project(origin, start);
  const to = project(destination, start);
  // 48pt each side, 98pt above the top pin and 50pt below the bottom pin.
  // Zero spans allow any scale on that axis, capped at neighborhood zoom.
  const fit = Math.min(
    (width - 96) / Math.abs(to.x - from.x),
    (mapHeight - 148) / Math.abs(to.y - from.y),
  );
  const zoom = Math.max(0, Math.min(17, Math.floor(Math.log2(fit / TILE_SIZE))));
  const count = 2 ** zoom;
  const scale = count * TILE_SIZE;
  const x0 = Math.round(((from.x + to.x) * scale - width) / 2);
  const y0 = Math.round(((from.y + to.y) * scale - height - topInset) / 2 - 24);
  const screen = (p: Point) => ({ x: p.x * scale - x0, y: p.y * scale - y0 });

  // Only the visible tiles. A very large web window shouldn't trigger a bulk download.
  const tiles = [];
  for (let i = Math.floor(x0 / TILE_SIZE); i * TILE_SIZE < x0 + width; i++) {
    const x = ((i % count) + count) % count;
    for (let j = Math.floor(y0 / TILE_SIZE); j * TILE_SIZE < y0 + height; j++) {
      if (j < 0 || j >= count) continue;
      if (tiles.length >= 60) return null;
      tiles.push({
        path: `${zoom}/${x}/${j}.png`,
        left: i * TILE_SIZE - x0,
        top: j * TILE_SIZE - y0,
      });
    }
  }
  return { tiles, origin: screen(from), destination: screen(to) };
}
