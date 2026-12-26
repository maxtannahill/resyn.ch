import { describe, expect, it } from "vitest";
import { silentWavBytes } from "../src/iosAudio";
import { flagEmoji, locationForZone } from "../src/locations";
import { isSummerTime, summerTimeLabel } from "../src/time";
import {
  cityCodeFor,
  cityGeo,
  formatUtcOffset,
  greatCirclePath,
  greatCirclePoints,
  longitudeFromMapX,
  mapModel,
  nearestPlaceByLongitude,
  placeFromMapX,
  placesByLongitude,
  project,
  renderWorldMap,
  STATION_GEO,
  utcBandRects,
} from "../src/worldMap";

describe("world map", () => {
  it("projects Singapore into the UTC+8 band and labels the city", () => {
    const singapore = locationForZone("Asia/Singapore");
    expect(cityCodeFor(singapore)).toBe("SIN");
    expect(formatUtcOffset(8 * 60)).toBe("UTC+8");
    const geo = cityGeo(singapore, 8 * 60);
    const pin = project(geo.lat, geo.lon);
    const bands = utcBandRects(8 * 60, geo.lon);
    expect(bands).toHaveLength(1);
    expect(pin.x).toBeGreaterThan(bands[0]!.x);
    expect(pin.x).toBeLessThan(bands[0]!.x + bands[0]!.width);
    const svg = renderWorldMap(mapModel("Asia/Singapore", "bpc", false, new Date("2026-01-15T04:00:00Z")));
    expect(svg).toContain("SIN · UTC+8");
    expect(svg).toContain("#000000");
    expect(svg).toContain("world-land");
    expect(svg).toContain("signal-arc");
    expect(svg).not.toContain("map-pulse");
  });

  it("plots each radio station and a great-circle arc to the selected city", () => {
    const singapore = cityGeo(locationForZone("Asia/Singapore"), 480);
    for (const station of Object.keys(STATION_GEO) as Array<keyof typeof STATION_GEO>) {
      const points = greatCirclePoints(STATION_GEO[station], singapore);
      expect(points[0]?.lat).toBeCloseTo(STATION_GEO[station].lat, 5);
      expect(points.at(-1)?.lat).toBeCloseTo(singapore.lat, 5);
      expect(greatCirclePath(STATION_GEO[station], singapore).startsWith("M")).toBe(true);
    }
    const boosted = renderWorldMap(mapModel("Asia/Singapore", "jjy40", true, new Date("2026-01-15T04:00:00Z")));
    expect(boosted).toContain("map-pulse");
    expect(boosted).toContain("Fukushima");
  });

  it("splits a UTC band that crosses the date line", () => {
    const bands = utcBandRects(12 * 60);
    expect(bands.length).toBeGreaterThan(1);
  });

  it("snaps map X positions to places from west to east", () => {
    expect(longitudeFromMapX(0)).toBe(-180);
    expect(longitudeFromMapX(360)).toBe(0);
    expect(longitudeFromMapX(720)).toBe(180);
    const ordered = placesByLongitude();
    expect(ordered[0]?.id).toBe("honolulu");
    expect(ordered.at(-1)?.id).toBe("auckland");
    const samples = [40, 120, 220, 360, 470, 560, 640, 700].map((x) => placeFromMapX(x));
    const offsets = samples.map((place) => place.timeZone);
    expect(offsets[0]).toBe("Pacific/Honolulu");
    expect(placeFromMapX(project(0, 103.82).x).timeZone).toBe("Asia/Singapore");
    expect(placeFromMapX(project(0, 0).x).iso3).toBe("UTC");
    expect(nearestPlaceByLongitude(-157.86).id).toBe("honolulu");
    for (let i = 1; i < samples.length; i++) {
      const prev = ordered.findIndex((place) => place.id === samples[i - 1]!.id);
      const next = ordered.findIndex((place) => place.id === samples[i]!.id);
      expect(next).toBeGreaterThanOrEqual(prev);
    }
  });
});

describe("place flags and summer time", () => {
  it("gives every listed city a flag and keeps Singapore on standard time", () => {
    expect(flagEmoji(locationForZone("Asia/Singapore"))).toBe("🇸🇬");
    expect(flagEmoji(locationForZone("America/New_York"))).toBe("🇺🇸");
    expect(flagEmoji(locationForZone("UTC"))).toBe("🌐");
    expect(summerTimeLabel(new Date("2026-12-25T12:00:00Z"), "Asia/Singapore")).toBe("STD");
    expect(isSummerTime(new Date("2026-07-15T12:00:00Z"), "America/New_York")).toBe(true);
    expect(isSummerTime(new Date("2026-12-25T12:00:00Z"), "America/New_York")).toBe(false);
    expect(isSummerTime(new Date("2026-12-25T12:00:00Z"), "Australia/Sydney")).toBe(true);
    expect(isSummerTime(new Date("2026-07-15T12:00:00Z"), "Australia/Sydney")).toBe(false);
  });
});

describe("iOS silent WAV", () => {
  it("builds a looping PCM WAV header without touching Web Audio sample rates", () => {
    const bytes = silentWavBytes();
    const ascii = String.fromCharCode(...bytes.slice(0, 12));
    expect(ascii.startsWith("RIFF")).toBe(true);
    expect(ascii.endsWith("WAVE")).toBe(true);
    expect(bytes.length).toBeGreaterThan(44);
    expect(bytes[44]).toBe(128);
  });
});
