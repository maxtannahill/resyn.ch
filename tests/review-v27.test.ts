import { describe, expect, it } from "vitest";
import { buildInstructions, compactGuide, junghansNeedsLocalAdjust } from "../src/instructions";
import { LOCATIONS } from "../src/locations";
import { recommend, resolveRecommendation } from "../src/recommend";
import { frameAt, frameBuildCount, resetFrameCache, STATIONS } from "../src/stations";
import { playTestSound, type TestSoundContext } from "../src/testSound";
import { scopeAttached } from "../src/audioScope";
import { zonedParts } from "../src/time";
import { cityOffsetMinutes, selectableCities } from "../src/cityTables";
import { homeCity, WATCHES, watchById } from "../src/watches";
import type { StationGroup } from "../src/types";

const CITY_OFFSET_MIN: Record<string, number> = {
  UTC: 0,
  LON: 0,
  DUB: 0,
  PAR: 60,
  BER: 60,
  MAD: 60,
  ROM: 60,
  AMS: 60,
  ZRH: 60,
  STO: 60,
  ATH: 120,
  CAI: 120,
  JNB: 120,
  DXB: 240,
  DEL: 330,
  BKK: 420,
  JKT: 420,
  "BJS/HKG": 480,
  BJS: 480,
  HKG: 480,
  SIN: 480,
  KUL: 480,
  MNL: 480,
  TPE: 480,
  TYO: 540,
  SEL: 540,
  SYD: 600,
  MEL: 600,
  AKL: 720,
  HNL: -600,
  LAX: -480,
  YVR: -480,
  DEN: -420,
  CHI: -360,
  MEX: -360,
  NYC: -300,
  YTO: -300,
  SAO: -180,
};

function standardOffsetMin(timeZone: string, date = new Date()): number {
  const year = date.getUTCFullYear();
  const january = zonedParts(new Date(Date.UTC(year, 0, 15, 12, 0, 0)), timeZone).offsetMin;
  const july = zonedParts(new Date(Date.UTC(year, 6, 15, 12, 0, 0)), timeZone).offsetMin;
  return Math.min(january, july);
}

function homeOffsetMin(code: string): number | null {
  if (code in CITY_OFFSET_MIN) return CITY_OFFSET_MIN[code]!;
  const match = /^([+−-]?)(\d+)(?::(\d+))?$/.exec(code);
  if (!match) return null;
  const sign = match[1] === "-" || match[1] === "−" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}

function supportsGroup(stations: string[], group: StationGroup): boolean {
  return stations.some((station) => STATIONS[station as keyof typeof STATIONS].group === group);
}

describe("watch by location matrix", () => {
  it("keeps civil time accurate for every watch and catalogue location", () => {
    const chinaFallback = new Set(["singapore", "hong-kong", "beijing"]);
    const reference = new Date("2026-06-15T12:00:00Z");
    for (const watch of WATCHES) {
      for (const location of LOCATIONS) {
        const rec = recommend("phone", location.timeZone, watch.id, location.name, false, 44100, reference);
        const home = homeCity(watch, location.timeZone, location.name, reference);
        const table = selectableCities(watch);
        if (watch.family !== "generic" || home.code !== "HOME") {
          expect(table.some((entry) => entry.code === home.code), `${watch.id} ${location.id} home ${home.code}`).toBe(true);
        }
        expect(table.some((entry) => entry.code === rec.listen.code), `${watch.id} ${location.id} listen ${rec.listen.code}`).toBe(true);
        const official = table.find((entry) => entry.code === home.code);
        if (official?.station === null) expect(home.receives, `${watch.id} ${home.code} must stay non-receiving`).toBe(false);
        expect(home.code, `${watch.id} ${location.id}`).toBe(rec.home.code);
        if (!chinaFallback.has(location.id) && standardOffsetMin(location.timeZone, reference) !== 480 && watch.family !== "generic") {
          expect(home.code === "BJS/HKG" || home.code === "BJS" || home.code === "HKG", `${watch.id} ${location.id} fell back to China`).toBe(false);
        }
        const expectedGroup = supportsGroup(watch.stations, location.region)
          ? location.region
          : STATIONS[rec.station].group;
        expect(STATIONS[rec.station].group, `${watch.id} ${location.id} station`).toBe(expectedGroup);
        expect(watch.stations).toContain(rec.station);

        const steps = buildInstructions({
          device: "phone",
          watch,
          station: rec.station,
          home: rec.home,
          listen: rec.listen,
          temporaryCity: rec.temporaryCity,
          locationName: location.name,
          timeZone: location.timeZone,
          date: reference,
        }).map((step) => `${step.title} ${step.detail}`).join(" ");

        if (watch.family === "junghans-mega") {
          const guide = compactGuide({
            device: "phone",
            watch,
            home: rec.home,
            listen: rec.listen,
            temporaryCity: rec.temporaryCity,
            timeZone: location.timeZone,
            station: rec.station,
            date: reference,
          }).join(" ");
          const rendered = `${steps} ${guide}`;
          expect(rec.unsupportedHomeOffset).toBeUndefined();
          expect(rendered).not.toMatch(/Borrow (EUR|JST|USA)|set (EUR|JST|USA)/);
          if (junghansNeedsLocalAdjust(location.timeZone, rec.station, reference)) {
            expect(rendered.toLowerCase()).toContain("hour hand");
          } else {
            expect(rendered.toLowerCase()).not.toContain("hour hand");
            expect(rendered).not.toMatch(/-60 min|−60 min|60 min/);
          }
          const residual = ((standardOffsetMin(location.timeZone, reference) % 60) + 60) % 60;
          if (residual > 0) {
            expect(rendered).toContain(`${residual} min`);
            expect(rendered.toLowerCase()).toContain("whole-hour");
          } else {
            expect(rendered).not.toMatch(/adjust [+−-]?\d+ min/);
          }
          continue;
        }

        const locationOffset = standardOffsetMin(location.timeZone, reference);
        const cityOffset = cityOffsetMinutes(watch, home.code) ?? homeOffsetMin(home.code);
        const tableHasOffset = table.some((entry) => entry.offsetMin === locationOffset);
        const guide = compactGuide({
          device: "phone",
          watch,
          home: rec.home,
          listen: rec.listen,
          temporaryCity: rec.temporaryCity,
          timeZone: location.timeZone,
          station: rec.station,
          unsupportedHomeOffset: rec.unsupportedHomeOffset,
          date: reference,
        }).join(" ");
        const rendered = `${steps} ${guide}`;
        expect(rendered).not.toContain("at the this watch has no");
        expect(rendered).not.toContain("this watch has no half-hour city for this place");
        if (watch.family === "generic") {
          expect(rec.unsupportedHomeOffset, `${watch.id} ${location.id} invented offset`).toBeUndefined();
          if (home.code === "HOME") {
            expect(rec.temporaryCity, `${watch.id} ${location.id} borrowed city`).toBe(true);
            expect(rendered.toLowerCase()).toMatch(/home city|back/);
          }
        } else if (tableHasOffset) {
          expect(cityOffset, `${watch.id} ${location.id} offset`).toBe(locationOffset);
          expect(rec.unsupportedHomeOffset).toBeUndefined();
        } else {
          expect(rec.temporaryCity, `${watch.id} ${location.id} needs restore`).toBe(true);
          expect(rec.unsupportedHomeOffset, `${watch.id} ${location.id} mismatch`).toBeTruthy();
          expect(rec.unsupportedHomeOffset?.targetOffsetMinutes).toBe(locationOffset);
          expect(rec.unsupportedHomeOffset?.cityOffsetMinutes).toBe(cityOffset);
          expect(rec.unsupportedHomeOffset?.deltaMinutes).toBe(locationOffset - (cityOffset ?? locationOffset));
          expect(home.hint).toBe(official?.hint);
          expect(rendered.toLowerCase()).toMatch(/manual|adjust|minutes/);
          expect(rendered).toContain(String(Math.abs(rec.unsupportedHomeOffset?.deltaMinutes ?? 0)));
          expect(rendered.toLowerCase()).not.toContain(`shows ${location.name.toLowerCase()} time`);
        }
        const borrowed = rec.temporaryCity || !home.receives || rec.home.code !== rec.listen.code;
        if (borrowed) {
          expect(rec.temporaryCity, `${watch.id} ${location.id} borrowed city`).toBe(true);
          expect(steps.toLowerCase()).toMatch(/back|restore|hour hand|adjust/);
        } else {
          expect(cityOffset, `${watch.id} ${location.id} city ${home.code}`).toBe(locationOffset);
        }
        if (cityOffset !== null && cityOffset !== locationOffset) {
          expect(borrowed, `${watch.id} ${location.id} wrong offset ${home.code}`).toBe(true);
        }
      }
    }
  });

  it("does not treat Athens, Cairo, Johannesburg, Mexico City, São Paulo, Jakarta, or New Delhi as a receiving China city", () => {
    const watch = watchById("citizen-at8020-54l");
    for (const location of LOCATIONS.filter((item) => ["athens", "cairo", "johannesburg", "mexico-city", "sao-paulo", "jakarta", "delhi"].includes(item.id))) {
      const home = homeCity(watch, location.timeZone, location.name);
      expect(home.code).not.toBe("BJS/HKG");
      const rec = recommend("phone", location.timeZone, watch.id, location.name);
      expect(STATIONS[rec.station].group).toBe(location.region);
    }
  });

  it("maps H800 Taipei, Delhi, Athens, and other catalogue cities to real H800 cities", () => {
    const watch = watchById("citizen-at8020-54l");
    const taipei = recommend("phone", "Asia/Taipei", watch.id, "Taipei");
    expect(taipei.home.code).toBe("BJS/HKG");
    expect(taipei.home.hint).toContain("21-second");
    expect(taipei.home.code).not.toBe("TPE");
    const delhi = recommend("phone", "Asia/Kolkata", watch.id, "New Delhi");
    expect(delhi.home.code).toBe("DEL");
    expect(delhi.home.receives).toBe(false);
    expect(delhi.temporaryCity).toBe(true);
    expect(delhi.listen.code).not.toBe("DEL");
    const athens = recommend("phone", "Europe/Athens", watch.id, "Athens");
    expect(athens.home.code).toBe("ATH");
    expect(athens.station).toBe("dcf77");
    expect(athens.home.receives).toBe(true);
    const expected: Record<string, string> = {
      Cairo: "ATH",
      Johannesburg: "ATH",
      "Mexico City": "CHI",
      "São Paulo": "RIO",
      Berlin: "PAR",
      Toronto: "NYC",
      Vancouver: "LAX",
    };
    for (const location of LOCATIONS.filter((item) => item.name in expected)) {
      expect(homeCity(watch, location.timeZone, location.name).code).toBe(expected[location.name]);
    }
  });

  it("returns a non-receiving home city for an unmatched place", () => {
    const home = homeCity(watchById("citizen-at8020-54l"), "Pacific/Fiji", "Suva");
    expect(home.receives).toBe(false);
    const rec = recommend("phone", "Pacific/Fiji", "citizen-at8020-54l", "Suva");
    expect(rec.temporaryCity).toBe(true);
  });
});

describe("manual station overrides", () => {
  it("rebuilds listen city, reason, and boost state for a manual WWVB override", () => {
    const boosted = resolveRecommendation("phone", "Asia/Singapore", "citizen-at8020-54l", "Singapore", true);
    expect(boosted.boost).toBe(true);
    expect(boosted.listen.code).toBe("TYO");
    const overridden = resolveRecommendation("phone", "Asia/Singapore", "citizen-at8020-54l", "Singapore", true, undefined, "wwvb");
    expect(overridden.station).toBe("wwvb");
    expect(overridden.boost).toBe(false);
    expect(overridden.listen.code).toBe("NYC");
    expect(overridden.reason).not.toContain("Japan");
    expect(overridden.temporaryCity).toBe(true);
  });

  it("keeps the recommended station metadata when the override matches the recommendation", () => {
    const plain = resolveRecommendation("phone", "Asia/Singapore", "citizen-at8020-54l", "Singapore", false, undefined, "bpc");
    const base = recommend("phone", "Asia/Singapore", "citizen-at8020-54l", "Singapore", false);
    expect(plain.listen.code).toBe(base.listen.code);
    expect(plain.reason).toBe(base.reason);
    expect(plain.boost).toBe(false);
  });
});

describe("test sound cleanup", () => {
  it("closes the audio context when resume rejects", async () => {
    let closed = false;
    const context = failingContext(() => {
      closed = true;
    });
    await expect(playTestSound({
      unlock: () => undefined,
      wait: async () => undefined,
      createContext: () => context,
    })).rejects.toThrow("resume failed");
    expect(closed).toBe(true);
    expect(scopeAttached()).toBe(false);
  });
});

describe("minute frame cache", () => {
  it("reuses a generated frame within the same station and minute", () => {
    resetFrameCache();
    const first = frameAt("msf", new Date("2026-12-25T15:44:01Z")).frame;
    const second = frameAt("msf", new Date("2026-12-25T15:44:40Z")).frame;
    expect(frameBuildCount()).toBe(1);
    expect(second).toBe(first);
    frameAt("msf", new Date("2026-12-25T15:45:00Z"));
    expect(frameBuildCount()).toBe(2);
    frameAt("dcf77", new Date("2026-12-25T15:45:00Z"));
    expect(frameBuildCount()).toBe(3);
  });
});

function failingContext(onClose: () => void): TestSoundContext {
  return {
    currentTime: 0,
    state: "suspended",
    destination: {} as AudioNode,
    resume: async () => {
      throw new Error("resume failed");
    },
    close: async () => {
      onClose();
    },
    createOscillator: () => ({}) as OscillatorNode,
    createGain: () => ({}) as GainNode,
  };
}
