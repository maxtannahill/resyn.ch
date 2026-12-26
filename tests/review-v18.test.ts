import { describe, expect, it } from "vitest";
import { STATION_IDS } from "../src/stations";
import { bestHarmonic, profileFor, validHarmonics, waveformForHarmonic } from "../src/recommend";
import { baseUrlDefaults, parseConfig } from "../src/urlState";
import { STATIONS } from "../src/stations";
import type { DeviceId, StationId, Waveform } from "../src/types";

const DEVICES: DeviceId[] = ["phone", "desktop", "wired"];
const SAMPLE_RATES = [24000, 32000, 44100, 48000];
const WAVES: Array<Waveform | undefined> = [undefined, "square", "sawtooth"];

describe("waveform and harmonic parity", () => {
  it("pairs every default and explicit waveform with a compatible harmonic", () => {
    for (const device of DEVICES) {
      for (const station of STATION_IDS) {
        for (const sampleRate of SAMPLE_RATES) {
          const automatic = profileFor(device, station, undefined, sampleRate);
          expect(automatic.wave, `${device} ${station} ${sampleRate} default wave`).toBe(waveformForHarmonic(automatic.harmonic));
          expect(automatic.wave === "square" && automatic.harmonic % 2 === 0).toBe(false);

          const squareChoices = validHarmonics(station, sampleRate, "square");
          const square = profileFor(device, station, undefined, sampleRate, "square");
          if (squareChoices.length === 0) {
            expect(validHarmonics(station, sampleRate, "square")).toEqual([]);
          } else {
            expect(square.harmonic % 2, `${device} ${station} ${sampleRate} square harmonic`).toBe(1);
            expect(square.wave).toBe("square");
            expect(squareChoices).toContain(square.harmonic);
          }

          for (const wave of WAVES) {
            if (wave === "square" && squareChoices.length === 0) continue;
            const profile = profileFor(device, station, undefined, sampleRate, wave);
            if (profile.wave === "square") expect(profile.harmonic % 2).toBe(1);
          }

          const defaults = baseUrlDefaults({
            device,
            loc: "UTC",
            watch: "generic",
          }, sampleRate);
          const home = profileFor(device, defaults.station, undefined, sampleRate);
          expect(defaults.wave).toBe(home.wave);
          expect(defaults.harmonic).toBe(home.harmonic);
        }
      }
    }
  });

  it("uses sawtooth for DCF77 harmonic 6 at 32 kHz and reselects an odd harmonic for square", () => {
    for (const device of DEVICES) {
      const automatic = profileFor(device, "dcf77", undefined, 32000);
      if (automatic.harmonic === 6) {
        expect(automatic.wave).toBe("sawtooth");
      } else {
        expect(automatic.wave).toBe(waveformForHarmonic(automatic.harmonic));
      }
      expect(automatic.wave === "square" && automatic.harmonic % 2 === 0).toBe(false);
      const square = profileFor(device, "dcf77", automatic.harmonic, 32000, "square");
      expect(square.harmonic % 2).toBe(1);
      expect(square.wave).toBe("square");
      expect(validHarmonics("dcf77", 32000, "square")).toContain(square.harmonic);
    }
    const desktop = profileFor("desktop", "dcf77", undefined, 44100);
    expect(desktop.harmonic).toBe(4);
    expect(desktop.wave).toBe("sawtooth");
    expect(profileFor("desktop", "dcf77", 4, 44100, "square").harmonic).toBe(5);
    expect(parseConfig("?device=desktop&loc=UTC&watch=generic&wave=square", { device: "desktop", loc: "UTC", watch: "generic" }).wave).toBe("square");
    expect(baseUrlDefaults({ device: "desktop", loc: "UTC", watch: "citizen-at8020-54l" }, 44100).wave).toBe("sawtooth");
  });

  it("never lets an explicit square URL keep an even harmonic", () => {
    const parsed = parseConfig("?device=desktop&station=dcf77&harmonic=4&wave=square&watch=generic", {
      device: "desktop",
      loc: "UTC",
      watch: "generic",
    });
    expect(parsed.wave).toBe("square");
    expect(parsed.harmonic! % 2).toBe(1);
    expect(bestHarmonic("desktop", STATIONS.dcf77.carrierHz, 44100, "square", "dcf77") % 2).toBe(1);
  });
});
