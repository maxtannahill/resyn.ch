import { describe, expect, it } from "vitest";
import { Transmitter } from "../src/audio";
import { frameAt } from "../src/stations";
import { parseConfig } from "../src/urlState";
import { resolveConfig, writePrefs, PREFS_KEY } from "../src/prefs";
import { locationForZone } from "../src/locations";
import { recommend } from "../src/recommend";
import { compactGuide, buildInstructions } from "../src/instructions";
import { watchById } from "../src/watches";
import { selectableCities } from "../src/cityTables";

class FakeParam {
  value = 0;
  setValueAtTime(): void {}
  cancelScheduledValues(): void {}
}
class FakeNode {
  connect(): this { return this; }
  disconnect(): void {}
}
class FakeAudioContext {
  currentTime = 0;
  sampleRate = 48000;
  state = "running";
  destination = new FakeNode();
  resumeFails = false;
  resume = async () => {
    if (this.resumeFails) throw new Error("resume failed");
    this.state = "running";
  };
  close = async () => { this.state = "closed"; };
  createOscillator() {
    return { type: "sine", frequency: { value: 0 }, connect: () => undefined, disconnect: () => undefined, start: () => undefined, stop: () => undefined };
  }
  createGain() {
    return { gain: new FakeParam(), connect: () => undefined, disconnect: () => undefined };
  }
  createAnalyser() {
    return { fftSize: 2048, smoothingTimeConstant: 0, connect: () => undefined, disconnect: () => undefined, getByteTimeDomainData: (target: Uint8Array) => target.fill(128) };
  }
  addEventListener(): void {}
  removeEventListener(): void {}
}

describe("generic watch guidance", () => {
  it("keeps Berlin generic guidance free of invented city offsets", () => {
    const watch = watchById("generic");
    const rec = recommend("phone", "Europe/Berlin", "generic", "Berlin");
    expect(rec.unsupportedHomeOffset).toBeUndefined();
    expect(rec.home.unsupportedHomeOffset).toBeUndefined();
    const text = [
      ...compactGuide({
        device: "phone",
        watch,
        home: rec.home,
        listen: rec.listen,
        temporaryCity: rec.temporaryCity,
        timeZone: "Europe/Berlin",
        station: rec.station,
      }),
      ...buildInstructions({
        device: "phone",
        watch,
        station: rec.station,
        home: rec.home,
        listen: rec.listen,
        temporaryCity: rec.temporaryCity,
        locationName: "Berlin",
        timeZone: "Europe/Berlin",
      }).map((step) => `${step.title} ${step.detail}`),
    ].join(" ");
    expect(text).not.toContain("no selectable city");
    expect(text).not.toContain("UTC+1");
    expect(text).not.toContain("+60");
    expect(text.toLowerCase()).toContain("home city");
  });
});

describe("Casio transmitter maps", () => {
  it("keeps PRW-35 on Taipei JJY without switching to Tokyo", () => {
    const rec = recommend("phone", "Asia/Taipei", "casio-prw-35", "Taipei");
    expect(rec.listen.code).toBe("TPE");
    expect(rec.temporaryCity).toBe(false);
    expect(selectableCities(watchById("casio-prw-35")).find((city) => city.code === "TPE")?.station).toBe("jjy40");
    expect(selectableCities(watchById("casio-prw-35")).find((city) => city.code === "HKG")?.station).toBe("bpc");
    expect(selectableCities(watchById("casio-gw-m5610u")).find((city) => city.code === "TPE")?.station).toBe("jjy40");
  });
});

describe("minute frame snapshot", () => {
  it("emits the current minute frame at second 59", async () => {
    const reference = new Date("2026-12-25T15:45:59.500Z");
    const RealDate = Date;
    const now = reference.getTime();
    // Keep Date construction intact while pinning Date.now for the scheduler.
    Date.now = () => now;
    try {
      const transmitter = new Transmitter(() => new FakeAudioContext() as unknown as AudioContext);
      const snapshot = await new Promise<{ second: number; symbols: string[] }>((resolve) => {
        transmitter.onUpdate((next) => {
          if (next.symbols.length === 60) resolve(next);
        });
        void transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.06, offsetMs: 0 });
      });
      const current = frameAt("jjy40", new Date("2026-12-25T15:45:00.000Z"), 0).frame.symbols;
      const next = frameAt("jjy40", new Date("2026-12-25T15:46:00.000Z"), 0).frame.symbols;
      expect(snapshot.second).toBe(59);
      expect(snapshot.symbols).toEqual(current);
      expect(snapshot.symbols).not.toEqual(next);
      await transmitter.stop();
    } finally {
      Date.now = RealDate.now;
    }
  });
});

describe("rejected audio resume", () => {
  it("closes the context and oscillator when the initial resume rejects", async () => {
    const context = new FakeAudioContext();
    context.resumeFails = true;
    const transmitter = new Transmitter(() => context as unknown as AudioContext);
    await expect(transmitter.start({ station: "wwvb", baseHz: 15000, wave: "square", gain: 0.06, offsetMs: 0 })).rejects.toThrow("resume failed");
    expect(transmitter.openContextCount).toBe(0);
    expect(transmitter.runningOscillatorCount).toBe(0);
    expect(transmitter.running).toBe(false);
  });
});

describe("location identity", () => {
  it("keeps Osaka distinct from Tokyo across prefs and URLs", () => {
    expect(locationForZone("osaka").name).toBe("Osaka");
    expect(locationForZone("Asia/Tokyo").name).toBe("Tokyo");
    expect(parseConfig("?loc=osaka", { device: "desktop", loc: "UTC", watch: "generic" }).loc).toBe("osaka");
    expect(parseConfig("?loc=Asia/Tokyo", { device: "desktop", loc: "UTC", watch: "generic" }).loc).toBe("Asia/Tokyo");
    expect(parseConfig("?loc=Asia/Singapore", { device: "desktop", loc: "UTC", watch: "generic" }).loc).toBe("Asia/Singapore");
    expect(parseConfig("?loc=Europe/London", { device: "desktop", loc: "UTC", watch: "generic" }).loc).toBe("Europe/London");

    const data: Record<string, string> = {};
    const storage = {
      getItem: (key: string) => data[key] ?? null,
      setItem: (key: string, value: string) => { data[key] = value; },
    };
    writePrefs({ device: "phone", loc: "osaka", watch: "citizen-at8020-54l" }, storage);
    expect(JSON.parse(data[PREFS_KEY]!).loc).toBe("osaka");
    expect(resolveConfig("", { device: "desktop", loc: "UTC", watch: "generic" }, storage).loc).toBe("osaka");
    expect(resolveConfig("?loc=Asia/Tokyo", { device: "desktop", loc: "UTC", watch: "generic" }, storage).loc).toBe("Asia/Tokyo");
  });
});
