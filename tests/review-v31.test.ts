import { afterEach, describe, expect, it } from "vitest";
import { Transmitter } from "../src/audio";
import { profileFor, validHarmonics } from "../src/recommend";
import { renderSignalMonitor } from "../src/signalMonitor";
import { zonedParts } from "../src/time";

class FakeParam {
  value = 0;
  setValueAtTime(value: number): void {
    this.value = value;
  }
  cancelScheduledValues(): void {}
}

class FakeNode {
  connect(): this {
    return this;
  }
  disconnect(): void {}
}

class FakeContext {
  currentTime = 0;
  state = "running";
  destination = new FakeNode();
  oscillator = { type: "sine", frequency: { value: 0 }, connect: () => this.oscillator, disconnect: () => undefined, start: () => undefined, stop: () => undefined };
  resumeFails = false;
  resumeDelayMs = 0;
  closed = false;
  private listeners = new Map<string, Set<() => void>>();
  constructor(readonly sampleRate: number) {}
  resume = async () => {
    if (this.resumeDelayMs) await new Promise((resolve) => setTimeout(resolve, this.resumeDelayMs));
    if (this.resumeFails) throw new Error("resume failed");
    this.state = "running";
  };
  close = async () => {
    this.closed = true;
    this.state = "closed";
  };
  createOscillator() {
    return this.oscillator;
  }
  createGain() {
    return { gain: new FakeParam(), connect: () => undefined, disconnect: () => undefined };
  }
  createAnalyser() {
    return { fftSize: 2048, smoothingTimeConstant: 0, connect: () => undefined, disconnect: () => undefined, getByteTimeDomainData: (target: Uint8Array) => target.fill(128) };
  }
  addEventListener(type: string, listener: () => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }
  setState(state: string): void {
    this.state = state;
    for (const listener of this.listeners.get("statechange") ?? []) listener();
  }
}

const contexts: FakeContext[] = [];

function transmitterFor(sampleRate: number): { transmitter: Transmitter; context: () => FakeContext } {
  const transmitter = new Transmitter(() => {
    const context = new FakeContext(sampleRate);
    contexts.push(context);
    return context as unknown as AudioContext;
  });
  return { transmitter, context: () => contexts[contexts.length - 1]! };
}

afterEach(() => {
  contexts.length = 0;
});

describe("sample-rate aware first sync", () => {
  it("matches oscillator frequency, harmonic, and active state at 24, 32, 44.1, and 48 kHz", async () => {
    for (const sampleRate of [24000, 32000, 44100, 48000]) {
      const { transmitter, context } = transmitterFor(sampleRate);
      await transmitter.start((rate) => {
        const profile = profileFor("phone", "dcf77", undefined, rate);
        return { station: "dcf77", baseHz: profile.baseHz, wave: "square", gain: 0.06, offsetMs: 0 };
      });
      const profile = profileFor("phone", "dcf77", undefined, sampleRate);
      expect(validHarmonics("dcf77", sampleRate).length).toBeGreaterThan(0);
      expect(transmitter.active?.baseHz).toBeCloseTo(profile.baseHz, 5);
      expect(context().oscillator.frequency.value).toBeCloseTo(profile.baseHz, 5);
      expect(transmitter.running).toBe(true);
      await transmitter.stop();
    }
  });
});

describe("audio interruption", () => {
  it("stops cleanly when the context is interrupted or suspended and resume fails", async () => {
    const { transmitter, context } = transmitterFor(48000);
    let interrupted = 0;
    transmitter.onInterrupt(() => {
      interrupted += 1;
    });
    await transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.06, offsetMs: 0 });
    context().resumeFails = true;
    context().setState("interrupted");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(transmitter.running).toBe(false);
    expect(interrupted).toBe(1);

    const second = transmitterFor(48000);
    let secondInterrupted = 0;
    second.transmitter.onInterrupt(() => {
      secondInterrupted += 1;
    });
    await second.transmitter.start({ station: "wwvb", baseHz: 15000, wave: "square", gain: 0.06, offsetMs: 0 });
    second.context().resumeFails = true;
    second.context().setState("suspended");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(second.transmitter.running).toBe(false);
    expect(secondInterrupted).toBe(1);
  });

  it("does not report an interruption when stop races a delayed resume", async () => {
    const { transmitter, context } = transmitterFor(48000);
    let interrupted = 0;
    transmitter.onInterrupt(() => {
      interrupted += 1;
    });
    await transmitter.start({ station: "dcf77", baseHz: 15500, wave: "square", gain: 0.06, offsetMs: 0 });
    context().resumeDelayMs = 50;
    context().setState("interrupted");
    await new Promise((resolve) => setTimeout(resolve, 0));
    await transmitter.stop();
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(interrupted).toBe(0);
    expect(transmitter.running).toBe(false);
  });

  it("keeps a restarted session running when the previous resume is still pending", async () => {
    const { transmitter, context } = transmitterFor(48000);
    let interrupted = 0;
    transmitter.onInterrupt(() => {
      interrupted += 1;
    });
    await transmitter.start({ station: "dcf77", baseHz: 15500, wave: "square", gain: 0.06, offsetMs: 0 });
    const first = context();
    first.resumeDelayMs = 50;
    first.setState("interrupted");
    await new Promise((resolve) => setTimeout(resolve, 0));
    await transmitter.stop();
    await transmitter.start({ station: "msf", baseHz: 20000, wave: "square", gain: 0.06, offsetMs: 0 });
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(interrupted).toBe(0);
    expect(transmitter.running).toBe(true);
    expect(transmitter.active?.station).toBe("msf");
    await transmitter.stop();
  });

  it("reports a genuine interruption exactly once", async () => {
    const { transmitter, context } = transmitterFor(48000);
    let interrupted = 0;
    transmitter.onInterrupt(() => {
      interrupted += 1;
    });
    await transmitter.start({ station: "jjy40", baseHz: 40000 / 3, wave: "square", gain: 0.06, offsetMs: 0 });
    context().resumeFails = true;
    context().setState("interrupted");
    context().setState("interrupted");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(interrupted).toBe(1);
    expect(transmitter.running).toBe(false);
  });

  it("emits running false while the audio context is suspended", async () => {
    const { transmitter, context } = transmitterFor(48000);
    const snapshots: boolean[] = [];
    transmitter.onUpdate((snapshot) => {
      snapshots.push(snapshot.running);
    });
    await transmitter.start({ station: "wwvb", baseHz: 15000, wave: "square", gain: 0.06, offsetMs: 0 });
    expect(transmitter.running).toBe(true);
    context().state = "suspended";
    expect(transmitter.running).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(snapshots.at(-1)).toBe(false);
    expect(transmitter.running).toBe(false);
    await transmitter.stop();
  });

  it("resumes and reacquires the wake lock when the page becomes visible", async () => {
    const listeners = new Map<string, () => void>();
    const fakeDocument = {
      visibilityState: "hidden",
      addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
      removeEventListener: (type: string) => listeners.delete(type),
      querySelector: () => null,
    };
    const previous = globalThis.document;
    Object.defineProperty(globalThis, "document", { configurable: true, value: fakeDocument });
    let wakeRequests = 0;
    const previousNavigator = globalThis.navigator;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        wakeLock: {
          request: async () => {
            wakeRequests += 1;
            return { release: async () => undefined };
          },
        },
      },
    });
    try {
      const { transmitter, context } = transmitterFor(48000);
      await transmitter.start({ station: "msf", baseHz: 20000, wave: "square", gain: 0.06, offsetMs: 0 });
      const startedLocks = wakeRequests;
      context().state = "suspended";
      fakeDocument.visibilityState = "visible";
      listeners.get("visibilitychange")?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(context().state).toBe("running");
      expect(transmitter.running).toBe(true);
      expect(wakeRequests).toBeGreaterThan(startedLocks);
      await transmitter.stop();
      expect(listeners.has("visibilitychange")).toBe(false);
    } finally {
      Object.defineProperty(globalThis, "document", { configurable: true, value: previous });
      Object.defineProperty(globalThis, "navigator", { configurable: true, value: previousNavigator });
    }
  });
});

describe("sync focus and decorative bars", () => {
  it("hides decorative minute-frame bars while leaving the station summary accessible", () => {
    const html = renderSignalMonitor("dcf77", new Date("2026-12-25T10:05:24Z"), false);
    expect(html).toContain('id="minute-frame" aria-hidden="true"');
    expect(html).toContain("DCF77 ·");
    expect(html).toContain('id="monitor-meta"');
    expect(html).not.toMatch(/id="monitor-meta"[^>]*aria-hidden/);
  });
});

describe("southern hemisphere DST", () => {
  it("marks Australia/Sydney as summer time in January and standard time in July", () => {
    expect(zonedParts(new Date("2026-01-15T12:00:00Z"), "Australia/Sydney").isDST).toBe(true);
    expect(zonedParts(new Date("2026-07-15T12:00:00Z"), "Australia/Sydney").isDST).toBe(false);
  });
});
