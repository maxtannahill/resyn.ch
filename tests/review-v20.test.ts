import { describe, expect, it } from "vitest";
import { profileFor, recommend, validHarmonics } from "../src/recommend";
import { baseUrlDefaults, parseConfig, serializeConfig } from "../src/urlState";
import type { AppConfig } from "../src/types";

const SAMPLE_RATE = 44100;
const DATE = new Date("2026-12-25T12:00:00Z");
const fallback: AppConfig = { device: "desktop", loc: "UTC", watch: "generic" };

function playback(config: AppConfig) {
  const rec = recommend(config.device, "UTC", config.watch, "UTC", Boolean(config.boost), SAMPLE_RATE, DATE);
  const station = config.station ?? rec.station;
  const profile = profileFor(config.device, station, config.harmonic, SAMPLE_RATE, config.wave);
  return { station, harmonic: profile.harmonic, wave: config.wave ?? profile.wave, baseHz: profile.baseHz };
}

describe("no-station harmonic URLs", () => {
  it("clamps an out-of-band harmonic against the recommended station and keeps square", () => {
    const parsed = parseConfig("?device=desktop&loc=UTC&watch=generic&harmonic=3&wave=square", fallback, SAMPLE_RATE, DATE);
    expect(parsed.station).toBeUndefined();
    expect(parsed.harmonic).toBe(5);
    expect(parsed.wave).toBe("square");
    expect(playback(parsed)).toEqual({ station: "dcf77", harmonic: 5, wave: "square", baseHz: 15500 });

    const query = serializeConfig(parsed, baseUrlDefaults(parsed, SAMPLE_RATE, DATE), SAMPLE_RATE, DATE);
    expect(query).toContain("harmonic=5");
    expect(query).not.toContain("harmonic=3");

    const reloaded = parseConfig(query, fallback, SAMPLE_RATE, DATE);
    expect(reloaded.harmonic).toBe(5);
    expect(playback(reloaded)).toEqual({ station: "dcf77", harmonic: 5, wave: "square", baseHz: 15500 });
  });

  it("round-trips no-station harmonics, including out-of-band values and explicit square links", () => {
    const recommended = recommend("desktop", "UTC", "generic", "UTC", false, SAMPLE_RATE, DATE);
    expect(recommended.station).toBe("dcf77");
    for (const wave of [undefined, "square", "sawtooth"] as const) {
      for (const harmonic of [2, 3, 4, 5, 6, 7, 8]) {
        const params = new URLSearchParams({
          device: "desktop",
          loc: "UTC",
          watch: "generic",
          harmonic: String(harmonic),
        });
        if (wave) params.set("wave", wave);
        const parsed = parseConfig(`?${params.toString()}`, fallback, SAMPLE_RATE, DATE);
        const valid = validHarmonics(recommended.station, SAMPLE_RATE, wave);
        expect(valid).toContain(parsed.harmonic);
        if (wave === "square") expect(parsed.harmonic! % 2).toBe(1);

        const before = playback(parsed);
        const query = serializeConfig(parsed, baseUrlDefaults(parsed, SAMPLE_RATE, DATE), SAMPLE_RATE, DATE);
        const reloaded = parseConfig(query, fallback, SAMPLE_RATE, DATE);
        expect(playback(reloaded), `${harmonic} ${wave ?? "auto"} via ${query}`).toEqual(before);
        if (parsed.harmonic !== baseUrlDefaults(parsed, SAMPLE_RATE, DATE).harmonic) {
          expect(reloaded.harmonic).toBe(parsed.harmonic);
        }
      }
    }
  });
});
