import { LOCATIONS, locationForZone, type LocationInfo } from "./locations";
import { STATIONS } from "./stations";
import { zonedParts } from "./time";
import type { StationId } from "./types";
import { WORLD_LAND_PATH, WORLD_VIEW } from "./worldLand";

export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface MapModel {
  location: LocationInfo;
  offsetMin: number;
  station: StationId;
  transmitting: boolean;
}

const CITY_GEO: Record<string, GeoPoint> = {
  singapore: { lat: 1.35, lon: 103.82 },
  "hong-kong": { lat: 22.32, lon: 114.17 },
  beijing: { lat: 39.9, lon: 116.41 },
  taipei: { lat: 25.03, lon: 121.57 },
  tokyo: { lat: 35.68, lon: 139.69 },
  osaka: { lat: 34.69, lon: 135.5 },
  seoul: { lat: 37.57, lon: 126.98 },
  bangkok: { lat: 13.76, lon: 100.5 },
  "kuala-lumpur": { lat: 3.14, lon: 101.69 },
  jakarta: { lat: -6.21, lon: 106.85 },
  manila: { lat: 14.6, lon: 120.98 },
  delhi: { lat: 28.61, lon: 77.21 },
  dubai: { lat: 25.2, lon: 55.27 },
  sydney: { lat: -33.87, lon: 151.21 },
  melbourne: { lat: -37.81, lon: 144.96 },
  auckland: { lat: -36.85, lon: 174.76 },
  london: { lat: 51.51, lon: -0.13 },
  dublin: { lat: 53.35, lon: -6.26 },
  paris: { lat: 48.86, lon: 2.35 },
  berlin: { lat: 52.52, lon: 13.41 },
  madrid: { lat: 40.42, lon: -3.7 },
  rome: { lat: 41.9, lon: 12.5 },
  amsterdam: { lat: 52.37, lon: 4.9 },
  zurich: { lat: 47.38, lon: 8.54 },
  stockholm: { lat: 59.33, lon: 18.07 },
  athens: { lat: 37.98, lon: 23.73 },
  "new-york": { lat: 40.71, lon: -74.01 },
  chicago: { lat: 41.88, lon: -87.63 },
  denver: { lat: 39.74, lon: -104.99 },
  "los-angeles": { lat: 34.05, lon: -118.24 },
  toronto: { lat: 43.65, lon: -79.38 },
  vancouver: { lat: 49.28, lon: -123.12 },
  "mexico-city": { lat: 19.43, lon: -99.13 },
  "sao-paulo": { lat: -23.55, lon: -46.63 },
  honolulu: { lat: 21.31, lon: -157.86 },
  johannesburg: { lat: -26.2, lon: 28.05 },
  cairo: { lat: 30.04, lon: 31.24 },
  utc: { lat: 51.48, lon: 0 },
};

export const STATION_GEO: Record<StationId, GeoPoint & { label: string }> = {
  bpc: { lat: 34.46, lon: 115.84, label: "Shangqiu" },
  jjy40: { lat: 37.37, lon: 140.85, label: "Fukushima" },
  jjy60: { lat: 33.47, lon: 130.18, label: "Kyushu" },
  dcf77: { lat: 50.02, lon: 9.01, label: "Mainflingen" },
  msf: { lat: 54.91, lon: -3.28, label: "Anthorn" },
  wwvb: { lat: 40.68, lon: -105.04, label: "Fort Collins" },
};

export function project(lat: number, lon: number): { x: number; y: number } {
  return {
    x: ((lon + 180) / 360) * WORLD_VIEW.width,
    y: ((90 - lat) / 180) * WORLD_VIEW.height,
  };
}

export function cityCodeFor(location: LocationInfo): string {
  const alias = location.aliases.find((item) => /^[a-z]{3}$/i.test(item));
  if (alias) return alias.toUpperCase();
  if (location.timeZone === "UTC") return "UTC";
  const compact = location.name.replace(/[^A-Za-z]/g, "");
  return (compact.slice(0, 3) || "LOC").toUpperCase();
}

export function formatUtcOffset(offsetMin: number): string {
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  return mm === 0 ? `UTC${sign}${hh}` : `UTC${sign}${hh}:${String(mm).padStart(2, "0")}`;
}

export function cityGeo(location: LocationInfo, offsetMin: number): GeoPoint {
  return CITY_GEO[location.id] ?? { lat: 18, lon: clampLon((offsetMin / 60) * 15) };
}

export function longitudeFromMapX(x: number, viewWidth = WORLD_VIEW.width): number {
  const clamped = Math.min(viewWidth, Math.max(0, x));
  return (clamped / viewWidth) * 360 - 180;
}

export function placesByLongitude(now = new Date()): LocationInfo[] {
  void now;
  return [...LOCATIONS].sort((a, b) => {
    const delta = cityGeo(a, 0).lon - cityGeo(b, 0).lon;
    return delta || a.name.localeCompare(b.name);
  });
}

export function nearestPlaceByLongitude(lon: number, places = placesByLongitude()): LocationInfo {
  const target = clampLon(lon);
  let best = places[0]!;
  let bestDelta = 360;
  for (const place of places) {
    const delta = longitudeDelta(cityGeo(place, 0).lon, target);
    if (delta < bestDelta) {
      best = place;
      bestDelta = delta;
    }
  }
  return best;
}

export function placeFromMapX(x: number, viewWidth = WORLD_VIEW.width): LocationInfo {
  return nearestPlaceByLongitude(longitudeFromMapX(x, viewWidth));
}

export function neighborPlace(timeZone: string, direction: -1 | 1): LocationInfo {
  const ordered = placesByLongitude();
  const current = locationForZone(timeZone);
  const index = Math.max(0, ordered.findIndex((place) => place.id === current.id));
  const next = ordered[(index + direction + ordered.length) % ordered.length]!;
  return next;
}

function longitudeDelta(a: number, b: number): number {
  const raw = Math.abs(clampLon(a) - clampLon(b));
  return Math.min(raw, 360 - raw);
}

export function utcBandRects(offsetMin: number, cityLon?: number): Array<{ x: number; width: number }> {
  const hours = offsetMin / 60;
  const center = hours * 15;
  let west = center - 7.5;
  let east = center + 7.5;
  if (cityLon !== undefined) {
    const lon = clampLon(cityLon);
    if (lon < west) west = lon - 3;
    if (lon > east) east = lon + 3;
  }
  return splitLongitudeSpan(west, east).map(([from, to]) => {
    const left = project(0, from).x;
    const right = project(0, to).x;
    return { x: left, width: Math.max(0.8, right - left) };
  });
}

export function greatCirclePoints(from: GeoPoint, to: GeoPoint, steps = 56): GeoPoint[] {
  const φ1 = rad(from.lat);
  const λ1 = rad(from.lon);
  const φ2 = rad(to.lat);
  const λ2 = rad(to.lon);
  const delta = 2 * Math.asin(Math.min(1, Math.sqrt(haversine(φ2 - φ1) + Math.cos(φ1) * Math.cos(φ2) * haversine(λ2 - λ1))));
  if (delta < 1e-6) return [from, to];
  const points: GeoPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const a = Math.sin((1 - f) * delta) / Math.sin(delta);
    const b = Math.sin(f * delta) / Math.sin(delta);
    const x = a * Math.cos(φ1) * Math.cos(λ1) + b * Math.cos(φ2) * Math.cos(λ2);
    const y = a * Math.cos(φ1) * Math.sin(λ1) + b * Math.cos(φ2) * Math.sin(λ2);
    const z = a * Math.sin(φ1) + b * Math.sin(φ2);
    points.push({
      lat: deg(Math.atan2(z, Math.hypot(x, y))),
      lon: deg(Math.atan2(y, x)),
    });
  }
  return points;
}

export function greatCirclePath(from: GeoPoint, to: GeoPoint): string {
  const points = greatCirclePoints(from, to);
  const parts: string[] = [];
  let drawing = false;
  let prevLon = points[0]?.lon ?? 0;
  for (const point of points) {
    const { x, y } = project(point.lat, point.lon);
    if (!drawing || Math.abs(point.lon - prevLon) > 180) {
      parts.push(`M${x.toFixed(1)} ${y.toFixed(1)}`);
      drawing = true;
    } else {
      parts.push(`L${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    prevLon = point.lon;
  }
  return parts.join(" ");
}

export function mapModel(timeZone: string, station: StationId, transmitting: boolean, now = new Date()): MapModel {
  const location = locationForZone(timeZone);
  return {
    location,
    offsetMin: zonedParts(now, location.timeZone).offsetMin,
    station,
    transmitting,
  };
}

export function renderWorldMap(model: MapModel): string {
  const city = cityGeo(model.location, model.offsetMin);
  const station = STATION_GEO[model.station];
  const pin = project(city.lat, city.lon);
  const tx = project(station.lat, station.lon);
  const code = cityCodeFor(model.location);
  const offset = formatUtcOffset(model.offsetMin);
  const label = `${code} · ${offset}`;
  const labelRight = pin.x > WORLD_VIEW.width * 0.72;
  const labelX = labelRight ? pin.x - 8 : pin.x + 8;
  const labelY = pin.y < 22 ? pin.y + 16 : pin.y - 8;
  const bands = utcBandRects(model.offsetMin, city.lon)
    .map((band) => `<rect class="tz-band" x="${band.x.toFixed(1)}" y="-720" width="${band.width.toFixed(1)}" height="1800" />`)
    .join("");
  const pulses = model.transmitting
    ? `<g class="tx-pulse" transform="translate(${tx.x.toFixed(1)} ${tx.y.toFixed(1)})">
        <circle class="map-pulse" r="5" />
        <circle class="map-pulse delay-1" r="5" />
        <circle class="map-pulse delay-2" r="5" />
      </g>`
    : "";

  return `
    <svg class="world-map" viewBox="0 0 ${WORLD_VIEW.width} ${WORLD_VIEW.height}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escapeXml(`${model.location.name} ${offset}, ${STATIONS[model.station].shortName} from ${station.label}`)}">
      <rect class="world-ocean" x="-720" y="-720" width="2160" height="1800" fill="#000000" />
      ${graticule()}
      ${bands}
      <path class="world-land" d="${WORLD_LAND_PATH}" />
      <path class="signal-arc" d="${greatCirclePath(station, city)}" />
      ${pulses}
      <circle class="station-mark" cx="${tx.x.toFixed(1)}" cy="${tx.y.toFixed(1)}" r="3.2" />
      <g class="city-pin" transform="translate(${pin.x.toFixed(1)} ${pin.y.toFixed(1)})">
        <path d="M0 0c-4.4 0-8-3.4-8-7.6C-8-12.4-4.2-16 0-16s8 3.6 8 8.4C8-3.4 4.4 0 0 0z" />
        <circle cy="-8.2" r="2.3" />
      </g>
      <text class="city-label" x="${labelX.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="${labelRight ? "end" : "start"}">${escapeXml(label)}</text>
    </svg>
  `;
}

function graticule(): string {
  const lines: string[] = [];
  for (let lon = -180; lon <= 180; lon += 15) {
    const x = project(0, lon).x;
    lines.push(`<line class="grat" x1="${x.toFixed(1)}" y1="-720" x2="${x.toFixed(1)}" y2="1080" />`);
  }
  for (const lat of [-60, -30, 0, 30, 60]) {
    const y = project(lat, 0).y;
    lines.push(`<line class="grat lat" x1="0" y1="${y.toFixed(1)}" x2="${WORLD_VIEW.width}" y2="${y.toFixed(1)}" />`);
  }
  return lines.join("");
}

function splitLongitudeSpan(west: number, east: number): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  let start = west;
  let end = east;
  while (start < -180) {
    start += 360;
    end += 360;
  }
  while (start > 180) {
    start -= 360;
    end -= 360;
  }
  if (end <= 180) {
    spans.push([start, end]);
  } else {
    spans.push([start, 180]);
    spans.push([-180, end - 360]);
  }
  return spans;
}

function clampLon(lon: number): number {
  let value = lon;
  while (value > 180) value -= 360;
  while (value < -180) value += 360;
  return value;
}

function haversine(delta: number): number {
  const s = Math.sin(delta / 2);
  return s * s;
}

function rad(value: number): number {
  return (value * Math.PI) / 180;
}

function deg(value: number): number {
  return (value * 180) / Math.PI;
}

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

export function fitWorldMap(svg: SVGSVGElement, width: number, height: number): void {
  if (width <= 0 || height <= 0) return;
  const aspect = width / height;
  if (aspect >= WORLD_VIEW.width / WORLD_VIEW.height) {
    svg.setAttribute("viewBox", `0 0 ${WORLD_VIEW.width} ${WORLD_VIEW.height}`);
    return;
  }
  const viewH = WORLD_VIEW.width / aspect;
  const pad = (viewH - WORLD_VIEW.height) / 2;
  svg.setAttribute("viewBox", `0 ${(-pad).toFixed(2)} ${WORLD_VIEW.width} ${viewH.toFixed(2)}`);
}
