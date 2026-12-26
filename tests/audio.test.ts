import { afterEach, describe, expect, it, vi } from "vitest";
import { levelAt, startingGain, Transmitter, type TransmitterOptions } from "../src/audio";
import { START_SYNC_LABEL, renderSyncAction } from "../src/chrome";
import { LiveControl } from "../src/liveControl";
import { frameAt } from "../src/stations";

class FakeParam {
  value = 0;
  events: Array<{ value: number; when: number }> = [];
  setValueAtTime(value: number, when: number): void {
    this.value = value;
    this.events.push({ value, when });
  }
  cancelScheduledValues(): void {
    this.events = this.events.slice(0, 1);
  }
}

class FakeNode {
  connect(): this {
    return this;
  }
  disconnect(): void {}
}

class FakeOscillator extends FakeNode {
  type = "sine";
  frequency = { value: 0 };
  start(): void {}
  stop(): void {}
}

class FakeGain extends FakeNode {
  gain = new FakeParam();
}

class FakeAnalyser extends FakeNode {
  fftSize = 2048;
  smoothingTimeConstant = 0;
  getByteTimeDomainData(target: Uint8Array): void {
    target.fill(128);
  }
}

class FakeAudioContext {
  currentTime = 0;
  sampleRate = 48000;
  state = "running";
  destination = new FakeNode();
  oscillator: FakeOscillator | null = null;
  gain: FakeGain | null = null;
  resume = async () => {
    if (this.resumeDelayMs) await new Promise((resolve) => setTimeout(resolve, this.resumeDelayMs));
    if (this.resumeFails) throw new Error("resume failed");
    this.state = "running";
  };
  resumeDelayMs = 0;
  closeDelayMs = 0;
  resumeFails = false;
  close = async () => {
    if (this.closeDelayMs) await new Promise((resolve) => setTimeout(resolve, this.closeDelayMs));
    this.state = "closed";
  };
  private listeners = new Map<string, Set<() => void>>();
  addEventListener(type: string, listener: () => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }
  emit(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }
  createOscillator(): FakeOscillator {
    this.oscillator = new FakeOscillator();
    return this.oscillator;
  }
  createGain(): FakeGain {
    const gain = new FakeGain();
    if (!this.gain) this.gain = gain;
    return gain;
  }
  createAnalyser(): FakeAnalyser {
    return new FakeAnalyser();
  }
}

const contexts: FakeAudioContext[] = [];

function makeTransmitter(): { transmitter: Transmitter; latest: () => FakeAudioContext } {
  const transmitter = new Transmitter(() => {
    const context = new FakeAudioContext();
    contexts.push(context);
    return context as unknown as AudioContext;
  });
  return {
    transmitter,
    latest: () => contexts[contexts.length - 1]!,
  };
}

afterEach(async () => {
  contexts.length = 0;
});

describe("live transmitter updates", () => {
  it("restarts with the new station, wave, gain, offset, and frequency", async () => {
    const { transmitter, latest } = makeTransmitter();
    const first: TransmitterOptions = { station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.06, offsetMs: 0 };
    await transmitter.start(first);
    expect(transmitter.running).toBe(true);
    expect(transmitter.active).toMatchObject(first);
    expect(latest().oscillator?.frequency.value).toBeCloseTo(40000 / 3, 5);
    expect(latest().oscillator?.type).toBe("square");

    const changes: TransmitterOptions[] = [
      { station: "dcf77", baseHz: 77500 / 5, wave: "square", gain: 0.06, offsetMs: 0 },
      { station: "msf", baseHz: 60000 / 3, wave: "sawtooth", gain: 0.06, offsetMs: 0 },
      { station: "bpc", baseHz: 68500 / 4, wave: "sawtooth", gain: 0.12, offsetMs: 0 },
      { station: "wwvb", baseHz: 60000 / 4, wave: "square", gain: 0.18, offsetMs: 750 },
    ];
    for (const next of changes) {
      await transmitter.start(next);
      expect(transmitter.active).toMatchObject(next);
      expect(latest().oscillator?.frequency.value).toBeCloseTo(next.baseHz, 5);
      expect(latest().oscillator?.type).toBe(next.wave);
      expect(latest().gain?.gain.events[0]?.value).toBeCloseTo(transmitter.startGain, 8);
    }
    await transmitter.stop();
    expect(transmitter.running).toBe(false);
  });

  it("leaves no running audio after overlapping starts and a stop", async () => {
    const transmitter = new Transmitter(() => {
      const context = new FakeAudioContext();
      context.resumeDelayMs = 30;
      contexts.push(context);
      return context as unknown as AudioContext;
    });
    const first = transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.06, offsetMs: 0 });
    const second = transmitter.start({ station: "dcf77", baseHz: 15500, wave: "sawtooth", gain: 0.08, offsetMs: 0 });
    await Promise.all([first, second]);
    await transmitter.stop();
    expect(transmitter.running).toBe(false);
    expect(transmitter.openContextCount).toBe(0);
    expect(transmitter.runningOscillatorCount).toBe(0);

    const inflight = transmitter.start({ station: "wwvb", baseHz: 15000, wave: "square", gain: 0.06, offsetMs: 0 });
    await transmitter.stop();
    await inflight;
    expect(transmitter.running).toBe(false);
    expect(transmitter.openContextCount).toBe(0);
    expect(transmitter.runningOscillatorCount).toBe(0);
  });

  it("re-establishes the current segment gain after a scheduling stall", async () => {
    const { transmitter, latest } = makeTransmitter();
    await transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.08, offsetMs: 0 });
    const before = latest().gain?.gain.events.length ?? 0;
    await new Promise((resolve) => setTimeout(resolve, 1900));
    const events = latest().gain?.gain.events ?? [];
    expect(events.length).toBeGreaterThan(before);
    expect(transmitter.running).toBe(true);
    await transmitter.stop();
  });
});

describe("initial transmitter gain", () => {
  it("matches levelAt at the start of seconds 0, 1, and marker seconds", async () => {
    const samples = [
      { station: "jjy40" as const, iso: "2026-12-25T10:05:00.000Z" },
      { station: "jjy40" as const, iso: "2026-12-25T10:05:00.120Z" },
      { station: "jjy40" as const, iso: "2026-12-25T10:05:01.040Z" },
      { station: "jjy40" as const, iso: "2026-12-25T10:05:01.620Z" },
      { station: "dcf77" as const, iso: "2026-12-25T10:05:00.050Z" },
      { station: "dcf77" as const, iso: "2026-12-25T10:05:00.180Z" },
      { station: "msf" as const, iso: "2026-12-25T10:05:00.200Z" },
      { station: "bpc" as const, iso: "2026-12-25T10:05:00.000Z" },
      { station: "wwvb" as const, iso: "2026-12-25T10:05:09.300Z" },
    ];
    for (const sample of samples) {
      const date = new Date(sample.iso);
      const options: TransmitterOptions = {
        station: sample.station,
        baseHz: 12000,
        wave: "square",
        gain: 0.08,
        offsetMs: 0,
      };
      const frame = frameAt(sample.station, date).frame;
      const expected = levelAt(frame, date.getSeconds(), date.getMilliseconds()) * options.gain;
      expect(startingGain(options, date)).toBeCloseTo(expected, 8);
    }
  });

  it("sets the live gain from the in-progress segment when Sync starts", async () => {
    const { transmitter, latest } = makeTransmitter();
    const offsetMs = 240;
    await transmitter.start({
      station: "jjy40",
      baseHz: 40000 / 3,
      wave: "square",
      gain: 0.08,
      offsetMs,
    });
    const date = new Date(Date.now() + offsetMs);
    const expected = startingGain({
      station: "jjy40",
      baseHz: 40000 / 3,
      wave: "square",
      gain: 0.08,
      offsetMs,
    }, date);
    expect(transmitter.startGain).toBeGreaterThan(0);
    expect(latest().gain?.gain.events[0]?.value).toBeCloseTo(transmitter.startGain, 5);
    expect(Math.abs(transmitter.startGain - expected)).toBeLessThan(0.08);
    await transmitter.stop();
  });

  it("updates live gain without creating extra AudioContexts", async () => {
    const { transmitter, latest } = makeTransmitter();
    await transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.06, offsetMs: 0 });
    const created = contexts.length;
    const live = new LiveControl(transmitter);
    for (const gain of [0.08, 0.1, 0.12, 0.14, 0.16, 0.18, 0.2, 0.22, 0.24, 0.26, 0.28, 0.3]) {
      live.setGain(gain);
      expect(transmitter.active?.gain).toBe(gain);
      expect(latest().gain?.gain.value).toBeGreaterThan(0);
    }
    expect(contexts.length).toBe(created);
    expect(transmitter.running).toBe(true);
    await transmitter.stop();
  });

  it("coalesces rapid restart-requiring changes so only the latest configuration runs", async () => {
    const transmitter = new Transmitter(() => {
      const context = new FakeAudioContext();
      context.resumeDelayMs = 40;
      contexts.push(context);
      return context as unknown as AudioContext;
    });
    const latest = () => contexts[contexts.length - 1]!;
    await transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.06, offsetMs: 0 });
    const live = new LiveControl(transmitter);
    const first = live.requestRestart({ station: "dcf77", baseHz: 77500 / 5, wave: "square", gain: 0.06, offsetMs: 0 });
    const second = live.requestRestart({ station: "msf", baseHz: 20000, wave: "sawtooth", gain: 0.06, offsetMs: 0 });
    const third = live.requestRestart({ station: "wwvb", baseHz: 15000, wave: "sawtooth", gain: 0.1, offsetMs: 200 });
    await Promise.all([first, second, third]);
    await live.requestRestart({ station: "wwvb", baseHz: 15000, wave: "sawtooth", gain: 0.1, offsetMs: 200 });
    expect(transmitter.active).toMatchObject({ station: "wwvb", baseHz: 15000, wave: "sawtooth", gain: 0.1, offsetMs: 200 });
    expect(latest().oscillator?.frequency.value).toBe(15000);
    expect(contexts.length).toBeLessThanOrEqual(3);
    await transmitter.stop();
  });
});

describe("home reset during sync", () => {
  it("stops audio, cancels a pending restart, and returns the start label", async () => {
    const { transmitter } = makeTransmitter();
    await transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.06, offsetMs: 0 });
    const live = new LiveControl(transmitter);
    contexts[0]!.resumeDelayMs = 50;
    const pending = live.requestRestart({ station: "dcf77", baseHz: 15500, wave: "sawtooth", gain: 0.08, offsetMs: 100 });
    await live.stop();
    await pending;
    expect(transmitter.running).toBe(false);
    expect(transmitter.active).toBeNull();
    expect(renderSyncAction(transmitter.running)).toContain(START_SYNC_LABEL);
    expect(renderSyncAction(transmitter.running)).not.toContain("STOP SYNC");
  });
});

describe("stale start close race", () => {
  it("does not close a newer context when an older start resumes from a delayed close", async () => {
    const { transmitter, latest } = makeTransmitter();
    await transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.06, offsetMs: 0 });
    latest().closeDelayMs = 40;
    const first = transmitter.start({ station: "dcf77", baseHz: 15500, wave: "square", gain: 0.06, offsetMs: 0 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = transmitter.start({ station: "wwvb", baseHz: 15000, wave: "square", gain: 0.06, offsetMs: 0 });
    await Promise.all([first, second]);
    expect(transmitter.running).toBe(true);
    expect(transmitter.active?.station).toBe("wwvb");
    expect(latest().state).toBe("running");
    await transmitter.stop();
  });
});

describe("wake lock lifetime", () => {
  it("releases a delayed wake lock that resolves after stop", async () => {
    let resolveLock: ((sentinel: { release: () => Promise<void> }) => void) | undefined;
    const sentinel = { release: vi.fn(async () => undefined) };
    const previousNavigator = globalThis.navigator;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        wakeLock: {
          request: () => new Promise((resolve) => {
            resolveLock = resolve;
          }),
        },
      },
    });
    try {
      const { transmitter } = makeTransmitter();
      const starting = transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.06, offsetMs: 0 });
      await vi.waitFor(() => {
        expect(resolveLock).toBeTypeOf("function");
      });
      await transmitter.stop();
      resolveLock!(sentinel);
      await starting;
      await vi.waitFor(() => {
        expect(sentinel.release).toHaveBeenCalledTimes(1);
      });
      expect(transmitter.running).toBe(false);
    } finally {
      Object.defineProperty(globalThis, "navigator", { configurable: true, value: previousNavigator });
    }
  });
});
