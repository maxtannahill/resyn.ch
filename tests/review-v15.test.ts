import { afterEach, describe, expect, it, vi } from "vitest";
import { Transmitter } from "../src/audio";
import { summariseSamples, type CalibrationSample } from "../src/calibration";
import { junghansResidualMinutes } from "../src/instructions";
import { recommend } from "../src/recommend";
import { standardOffsetMinutes } from "../src/cityTables";
import { zonedParts } from "../src/time";
import { clampOffsetMs } from "../src/urlState";
import { groupWatchesByBrand, homeCity, searchWatches, WATCHES } from "../src/watches";

class FakeParam {
  value = 0;
  events: Array<{ value: number; when: number }> = [];
  setValueAtTime(value: number, when: number): void {
    this.value = value;
    this.events.push({ value, when });
  }
  cancelCalls = 0;
  cancelScheduledValues(): void {
    this.cancelCalls += 1;
    this.events = this.events.slice(0, 1);
  }
}

class FakeNode {
  connect(): this {
    return this;
  }
  disconnect(): void {}
}

class FakeAudioContext {
  currentTime = 0;
  sampleRate = 48000;
  state = "running";
  destination = new FakeNode();
  oscillator: { stop: () => void; disconnect: () => void; connect: () => unknown; start: () => void; type: string; frequency: { value: number } } | null = null;
  gain: { gain: FakeParam; connect: () => undefined; disconnect: () => undefined } | null = null;
  closed = false;
  resume = async () => {
    this.state = "running";
  };
  close = async () => {
    this.closed = true;
    this.state = "closed";
  };
  createOscillator() {
    this.oscillator = {
      type: "sine",
      frequency: { value: 0 },
      connect: () => this.oscillator,
      disconnect: () => undefined,
      start: () => undefined,
      stop: () => undefined,
    };
    return this.oscillator;
  }
  createGain() {
    this.gain = { gain: new FakeParam(), connect: () => undefined, disconnect: () => undefined };
    return this.gain;
  }
  createAnalyser() {
    return { fftSize: 2048, smoothingTimeConstant: 0, connect: () => undefined, disconnect: () => undefined, getByteTimeDomainData: (target: Uint8Array) => target.fill(128) };
  }
  addEventListener(): void {}
  removeEventListener(): void {}
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("alphabetical watch catalogue", () => {
  it("sorts brands and models with numeric-aware alphabetical order", () => {
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    const groups = groupWatchesByBrand(searchWatches(""));
    const brands = groups.map((group) => group.brand);
    expect(brands).toEqual([...brands].sort((left, right) => collator.compare(left, right)));
    for (const group of groups) {
      const models = group.watches.map((watch) => watch.model);
      expect(models).toEqual([...models].sort((left, right) => collator.compare(left, right)));
    }
    expect(WATCHES.some((watch) => watch.id === "citizen-at8020-54l")).toBe(true);
  });
});

describe("calibration confidence", () => {
  it("rejects a single successful sample", () => {
    expect(() => summariseSamples([
      { rtt: 10, offsetMs: 40, quantisationMs: 0, source: "timeapi.io" },
    ])).toThrow("three successful samples");
  });

  it("rejects low-RTT samples whose offsets disagree wildly", () => {
    const samples: CalibrationSample[] = [
      { rtt: 10, offsetMs: 0, quantisationMs: 0, source: "timeapi.io" },
      { rtt: 10, offsetMs: 1000, quantisationMs: 0, source: "timeapi.io" },
      { rtt: 10, offsetMs: 2000, quantisationMs: 0, source: "timeapi.io" },
    ];
    expect(() => summariseSamples(samples)).toThrow("inconsistent");
  });

  it("includes kept-sample dispersion in the reported uncertainty", () => {
    const samples: CalibrationSample[] = [
      { rtt: 20, offsetMs: 100, quantisationMs: 0, source: "timeapi.io" },
      { rtt: 22, offsetMs: 130, quantisationMs: 0, source: "timeapi.io" },
      { rtt: 24, offsetMs: 110, quantisationMs: 0, source: "timeapi.io" },
    ];
    const result = summariseSamples(samples);
    expect(result.offsetMs).toBe(110);
    expect(result.uncertaintyMs).toBeGreaterThan(11);
    expect(result.uncertaintyMs).toBe(Math.ceil(22 / 2 + 20));
  });
});

describe("manual offset parsing", () => {
  it("rejects empty offset strings instead of coercing them to zero", () => {
    expect(clampOffsetMs("")).toBeNull();
    expect(clampOffsetMs("   ")).toBeNull();
    expect(clampOffsetMs("-5")).toBe(-5);
  });
});

describe("overlapping transmitter starts", () => {
  it("keeps the newer session running when an older wake lock resolves later", async () => {
    const pending: Array<(sentinel: { release: () => Promise<void> }) => void> = [];
    const sentinels = [
      { release: vi.fn(async () => undefined) },
      { release: vi.fn(async () => undefined) },
    ];
    const previousNavigator = globalThis.navigator;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        wakeLock: {
          request: () => new Promise((resolve) => {
            pending.push(resolve);
          }),
        },
      },
    });
    const contexts: FakeAudioContext[] = [];
    const transmitter = new Transmitter(() => {
      const context = new FakeAudioContext();
      contexts.push(context);
      return context as unknown as AudioContext;
    });

    const first = transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.06, offsetMs: 0 });
    await vi.waitFor(() => expect(pending.length).toBe(1));
    const second = transmitter.start({ station: "wwvb", baseHz: 15000, wave: "square", gain: 0.06, offsetMs: 0 });
    await vi.waitFor(() => expect(pending.length).toBe(2));
    pending[1]!(sentinels[1]!);
    await second;
    expect(transmitter.running).toBe(true);
    expect(transmitter.active?.station).toBe("wwvb");
    pending[0]!(sentinels[0]!);
    await first;
    expect(transmitter.running).toBe(true);
    expect(transmitter.active?.station).toBe("wwvb");
    expect(contexts[0]?.closed).toBe(true);
    expect(contexts[1]?.closed).toBe(false);
    expect(sentinels[0]!.release).toHaveBeenCalled();
    await transmitter.stop();
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: previousNavigator });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("backward clock scheduling", () => {
  it("reschedules gain automation after the wall clock steps backwards", async () => {
    let now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const context = new FakeAudioContext();
    const transmitter = new Transmitter(() => context as unknown as AudioContext);
    await transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.08, offsetMs: 0 });
    const beforeCancels = context.gain?.gain.cancelCalls ?? 0;
    now -= 30_000;
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(context.gain?.gain.cancelCalls ?? 0).toBeGreaterThan(beforeCancels);
    expect(context.gain?.gain.events.length ?? 0).toBeGreaterThan(1);
    expect(transmitter.running).toBe(true);
    await transmitter.stop();
  });
});

describe("reference-year city offsets", () => {
  it("derives standard offsets from the reference year rather than 2026", () => {
    for (const iso of ["2025-06-15T12:00:00Z", "2029-06-15T12:00:00Z"]) {
      const date = new Date(iso);
      const year = date.getUTCFullYear();
      const january = zonedParts(new Date(Date.UTC(year, 0, 15, 12, 0, 0)), "Australia/Sydney").offsetMin;
      const july = zonedParts(new Date(Date.UTC(year, 6, 15, 12, 0, 0)), "Australia/Sydney").offsetMin;
      expect(standardOffsetMinutes("Australia/Sydney", date)).toBe(Math.min(january, july));
      const home = homeCity(WATCHES[0]!, "Australia/Sydney", "Sydney", date);
      const rec = recommend("phone", "Australia/Sydney", "citizen-at8020-54l", "Sydney", false, 44100, date);
      expect(rec.home.code).toBe(home.code);
      expect(junghansResidualMinutes("Asia/Kolkata", date)).toBe(((Math.min(
        zonedParts(new Date(Date.UTC(year, 0, 15, 12, 0, 0)), "Asia/Kolkata").offsetMin,
        zonedParts(new Date(Date.UTC(year, 6, 15, 12, 0, 0)), "Asia/Kolkata").offsetMin,
      ) % 60) + 60) % 60);
    }
  });
});

describe("Intl formatter cache", () => {
  it("reuses DateTimeFormat instances for repeated timezone lookups", () => {
    const Original = Intl.DateTimeFormat;
    let constructed = 0;
    vi.stubGlobal("Intl", {
      ...Intl,
      DateTimeFormat: class extends Original {
        constructor(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
          constructed += 1;
          super(locales, options);
        }
      },
    });
    const date = new Date("2026-12-26T10:00:00.100Z");
    zonedParts(date, "Pacific/Chatham");
    const afterFirst = constructed;
    for (let index = 0; index < 40; index += 1) {
      zonedParts(new Date(date.getTime() + index), "Pacific/Chatham");
    }
    expect(constructed).toBe(afterFirst);
    expect(afterFirst).toBeLessThan(10);
  });
});
