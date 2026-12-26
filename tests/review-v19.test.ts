import { describe, expect, it } from "vitest";
import { STATION_IDS } from "../src/stations";
import { profileFor, recommend, validHarmonics } from "../src/recommend";
import { baseUrlDefaults, parseConfig, serializeConfig } from "../src/urlState";
import type { AppConfig, DeviceId, StationId, Waveform } from "../src/types";

const DEVICES: DeviceId[] = ["phone", "desktop", "wired"];
const WAVES: Waveform[] = ["square", "sawtooth"];
const SAMPLE_RATE = 44100;
const fallback: AppConfig = { device: "desktop", loc: "UTC", watch: "generic" };

function effective(config: AppConfig, device: DeviceId): { station: StationId; harmonic: number; wave: Waveform } {
  const rec = recommend(device, "UTC", "generic", "UTC", false, SAMPLE_RATE);
  const station = config.station ?? rec.station;
  const profile = profileFor(device, station, config.harmonic, SAMPLE_RATE, config.wave);
  return { station, harmonic: profile.harmonic, wave: config.wave ?? profile.wave };
}

describe("manual station URL round-trip", () => {
  it("preserves every device, station, harmonic, and waveform combination", () => {
    for (const device of DEVICES) {
      for (const station of STATION_IDS) {
        for (const wave of WAVES) {
          const harmonics = validHarmonics(station, SAMPLE_RATE, wave);
          for (const harmonic of harmonics) {
            const config: AppConfig = {
              device,
              loc: "UTC",
              watch: "generic",
              station,
              harmonic,
              wave,
            };
            const defaults = baseUrlDefaults(config, SAMPLE_RATE);
            const automatic = profileFor(device, station, undefined, SAMPLE_RATE);
            expect(defaults.harmonic, `${device} ${station} default harmonic`).toBe(automatic.harmonic);
            expect(defaults.wave, `${device} ${station} default wave`).toBe(automatic.wave);

            const query = serializeConfig(config, defaults);
            const parsed = parseConfig(query, { ...fallback, device }, SAMPLE_RATE);
            const before = effective(config, device);
            const after = effective(parsed, device);
            expect(after, `${device} ${station} harmonic ${harmonic} ${wave} via ${query}`).toEqual(before);
            expect(after.station).toBe(station);
            expect(after.harmonic).toBe(harmonic);
            expect(after.wave).toBe(wave);

            if (harmonic !== automatic.harmonic) expect(parsed.harmonic).toBe(harmonic);
            if (station !== defaults.station) expect(parsed.station).toBe(station);
            if (parsed.wave) expect(parsed.wave).toBe(wave);
          }
        }
      }
    }
  });

  it("keeps Desktop UTC WWVB harmonic 4 sawtooth across serialize and reload", () => {
    const config: AppConfig = {
      device: "desktop",
      loc: "UTC",
      watch: "generic",
      station: "wwvb",
      harmonic: 4,
      wave: "sawtooth",
    };
    const recommended = recommend("desktop", "UTC", "generic", "UTC", false, SAMPLE_RATE);
    expect(recommended.station).toBe("dcf77");
    expect(recommended.profile.harmonic).toBe(4);

    const defaults = baseUrlDefaults(config, SAMPLE_RATE);
    expect(defaults.station).toBe("dcf77");
    expect(defaults.harmonic).toBe(profileFor("desktop", "wwvb", undefined, SAMPLE_RATE).harmonic);
    expect(defaults.harmonic).not.toBe(4);

    const query = serializeConfig(config, defaults);
    expect(query).toContain("station=wwvb");
    expect(query).toContain("harmonic=4");

    const parsed = parseConfig(query, fallback, SAMPLE_RATE);
    const profile = profileFor("desktop", "wwvb", parsed.harmonic, SAMPLE_RATE, parsed.wave);
    expect(parsed.station).toBe("wwvb");
    expect(parsed.harmonic).toBe(4);
    expect(profile.harmonic).toBe(4);
    expect(profile.wave).toBe("sawtooth");
    expect(profile.baseHz).toBe(15000);
  });
});
