/**
 * @vitest-environment happy-dom
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PRIMARY_TIME_URL } from "../src/calibration";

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
  sampleRate = 48000;
  destination = new FakeNode();
  oscillator = {
    type: "sine",
    frequency: { value: 0 },
    connect: () => this.oscillator,
    disconnect: () => undefined,
    start: () => undefined,
    stop: () => undefined,
  };
  resume = async () => {
    this.state = "running";
  };
  close = async () => {
    this.state = "closed";
  };
  createOscillator() {
    return this.oscillator;
  }
  createGain() {
    return { gain: new FakeParam(), connect: () => undefined, disconnect: () => undefined };
  }
  createAnalyser() {
    return {
      fftSize: 2048,
      smoothingTimeConstant: 0,
      connect: () => undefined,
      disconnect: () => undefined,
      getByteTimeDomainData: (target: Uint8Array) => target.fill(128),
    };
  }
  addEventListener(): void {}
  removeEventListener(): void {}
}

async function waitFor(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("Timed out waiting for production UI state");
}

describe("production calibration and preference wiring", () => {
  const fetchCalls: string[] = [];
  let getTransmitter: () => import("../src/audio").Transmitter;
  let getClockOffsetMs: () => number;

  beforeAll(async () => {
    document.body.innerHTML = `<div id="app"></div>`;
    window.history.replaceState({}, "", "/?device=phone&station=dcf77&loc=Europe/Berlin");
    Object.defineProperty(globalThis, "AudioContext", {
      configurable: true,
      value: class {
        constructor() {
          return new FakeContext();
        }
      },
    });
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      fetchCalls.push(String(input));
      const now = new Date(Date.now() + 180);
      if (init?.method === "HEAD") {
        return new Response(null, { status: 200, headers: { date: now.toUTCString() } });
      }
      if (String(input) === PRIMARY_TIME_URL) {
        return new Response(JSON.stringify({
          year: now.getUTCFullYear(),
          month: now.getUTCMonth() + 1,
          day: now.getUTCDate(),
          hour: now.getUTCHours(),
          minute: now.getUTCMinutes(),
          seconds: now.getUTCSeconds(),
          milliSeconds: now.getUTCMilliseconds(),
        }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(now.toISOString(), { status: 200 });
    });
    const main = await import("../src/main");
    main.mountApp();
    getTransmitter = main.getTransmitter;
    getClockOffsetMs = main.getClockOffsetMs;
  });

  afterAll(async () => {
    if (getTransmitter?.().running) await getTransmitter().stop();
    vi.unstubAllGlobals();
  });

  it("does not fetch a time API when the app mounts", () => {
    expect(fetchCalls).toEqual([]);
    expect(document.querySelector("#cal-badge")).toBeNull();
  });

  it("applies an opt-in calibration offset to the UI and transmitter, then resets it", async () => {
    if (!document.querySelector("#calibrate")) {
      document.querySelector<HTMLButtonElement>("#advanced")!.click();
      await waitFor(() => document.querySelector("#calibrate") !== null);
    }
    document.querySelector<HTMLButtonElement>("#calibrate")!.click();
    await waitFor(() => (document.querySelector("#calibrate-status")?.textContent ?? "").includes("Calibrated:"), 8000);
    expect(fetchCalls.length).toBeGreaterThanOrEqual(5);
    expect(getClockOffsetMs()).not.toBe(0);
    expect(document.querySelector("#cal-badge")?.textContent).toBe("CAL");

    document.querySelector<HTMLButtonElement>("[data-close]")?.click();
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      await waitFor(() => document.querySelector("#calibrate") === null);
    }
    document.querySelector<HTMLButtonElement>("#toggle")!.click();
    await waitFor(() => getTransmitter().running);
    expect(getTransmitter().active?.offsetMs).toBe(getClockOffsetMs());

    document.querySelector<HTMLButtonElement>("#toggle")!.click();
    await waitFor(() => !getTransmitter().running);
    if (!document.querySelector("#calibrate-reset")) {
      document.querySelector<HTMLButtonElement>("#advanced")!.click();
      await waitFor(() => document.querySelector("#calibrate-reset") !== null);
    }
    document.querySelector<HTMLButtonElement>("#calibrate-reset")!.click();
    await waitFor(() => document.querySelector("#calibrate-status")?.textContent === "Device clock", 5000);
    expect(getClockOffsetMs()).toBe(0);
    expect(document.querySelector("#cal-badge")).toBeNull();
  }, 15000);
});
