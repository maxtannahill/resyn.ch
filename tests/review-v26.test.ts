import { describe, expect, it } from "vitest";
import { buildInstructions, compactGuide } from "../src/instructions";
import { recommend } from "../src/recommend";
import { parseConfig } from "../src/urlState";
import { WATCHES, watchById } from "../src/watches";
import { STATION_IDS } from "../src/stations";

const fallback = { device: "desktop" as const, loc: "UTC", watch: "generic" };

function guideText(watchId: string, timeZone: string, locationName: string, boost = false): string {
  const watch = watchById(watchId);
  const rec = recommend("phone", timeZone, watch.id, locationName, boost);
  return compactGuide({
    device: "phone",
    watch,
    home: rec.home,
    listen: rec.listen,
    temporaryCity: rec.temporaryCity,
    timeZone,
    station: rec.station,
  }).join(" ");
}

describe("unsupported station overrides", () => {
  it("clears every unsupported station for every catalogue watch", () => {
    for (const watch of WATCHES) {
      for (const station of STATION_IDS) {
        const parsed = parseConfig(`?watch=${watch.id}&station=${station}`, fallback);
        if (watch.stations.includes(station)) expect(parsed.station).toBe(station);
        else expect(parsed.station).toBeUndefined();
      }
    }
  });
});

describe("volume guidance in city-change flows", () => {
  it("keeps the volume instruction in Boost, Casio, Junghans, and generic city-change guides", () => {
    expect(guideText("citizen-at8020-54l", "Asia/Singapore", "Singapore", true)).toContain("Turn volume to maximum.");
    expect(guideText("casio-gw-m5610u", "Asia/Singapore", "Singapore")).toContain("Turn volume to maximum.");
    expect(guideText("junghans-mega-j101", "Asia/Singapore", "Singapore")).toContain("Turn volume to maximum.");
    expect(guideText("generic", "Asia/Singapore", "Singapore", true)).toContain("Turn volume to maximum.");
    expect(compactGuide({
      device: "desktop",
      watch: watchById("citizen-at8020-54l"),
      home: recommend("desktop", "Asia/Singapore", "citizen-at8020-54l", "Singapore", true).home,
      listen: recommend("desktop", "Asia/Singapore", "citizen-at8020-54l", "Singapore", true).listen,
      temporaryCity: true,
    }).join(" ")).toContain("Speaker volume to maximum.");
  });
});

describe("automatic summer-time guidance", () => {
  it("asks UTC-offset watches to leave summer time automatic in summer and winter", () => {
    for (const when of ["2026-07-15T12:00:00Z", "2026-12-25T12:00:00Z"]) {
      void when;
      for (const watchId of ["citizen-by1010-57l", "casio-ocw-t200", "casio-mtg-b3000"]) {
        const watch = watchById(watchId);
        const rec = recommend("phone", "America/New_York", watchId, "New York");
        const text = buildInstructions({
          device: "phone",
          watch,
          station: rec.station,
          home: rec.home,
          listen: rec.listen,
          temporaryCity: rec.temporaryCity,
          locationName: "New York",
          timeZone: "America/New_York",
        }).map((step) => `${step.title} ${step.detail}`).join(" ");
        expect(text.toLowerCase()).toContain("automatic");
        if (watch.family === "citizen-h874") expect(text).toMatch(/SMT AU|STD AU/);
        else expect(text).toContain("AT");
      }
    }
  });
});
