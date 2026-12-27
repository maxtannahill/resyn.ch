/**
 * @vitest-environment happy-dom
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { formatHz, profileFor, validHarmonics } from "../src/recommend";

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
  oscillator = {
    type: "sine",
    frequency: { value: 0 },
    connect: () => this.oscillator,
    disconnect: () => undefined,
    start: () => undefined,
    stop: () => undefined,
  };
  constructor(readonly sampleRate: number) {}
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

const contexts: FakeContext[] = [];
let forcedSampleRate = 48000;

async function waitFor(predicate: () => boolean, timeoutMs = 1500): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("Timed out waiting for production UI state");
}

describe("production src/main.ts wiring", () => {
  let getTransmitter: () => import("../src/audio").Transmitter;

  beforeAll(async () => {
    document.body.innerHTML = `<div id="app"></div>`;
    window.history.replaceState({}, "", "/?device=phone&station=dcf77&loc=Europe/Berlin");
    Object.defineProperty(globalThis, "AudioContext", {
      configurable: true,
      value: class {
        constructor() {
          const context = new FakeContext(forcedSampleRate);
          contexts.push(context);
          return context;
        }
      },
    });
    const main = await import("../src/main");
    main.mountApp();
    getTransmitter = main.getTransmitter;
  });

  afterAll(async () => {
    if (getTransmitter?.().running) await getTransmitter().stop();
  });

  it("keeps keyboard focus on #toggle through real start and stop transitions", async () => {
    forcedSampleRate = 48000;
    const toggle = document.querySelector<HTMLButtonElement>("#toggle");
    expect(toggle).toBeTruthy();
    toggle!.focus();
    expect(document.activeElement?.id).toBe("toggle");

    toggle!.click();
    await waitFor(() => getTransmitter().running && document.querySelector("#toggle")?.textContent?.includes("STOP SYNC") === true);
    expect(document.activeElement?.id).toBe("toggle");

    document.querySelector<HTMLButtonElement>("#toggle")!.click();
    await waitFor(() => !getTransmitter().running && document.querySelector("#toggle")?.textContent?.includes("START AUDIO SYNC") === true);
    expect(document.activeElement?.id).toBe("toggle");
  });

  it("agrees on oscillator, UI harmonic, and active state for the first sync at 24, 32, 44.1, and 48 kHz", async () => {
    for (const sampleRate of [24000, 32000, 44100, 48000]) {
      forcedSampleRate = sampleRate;
      if (getTransmitter().running) {
        document.querySelector<HTMLButtonElement>("#toggle")!.click();
        await waitFor(() => !getTransmitter().running);
      }
      document.querySelector<HTMLButtonElement>("#toggle")!.click();
      await waitFor(() => getTransmitter().running);
      const profile = profileFor("phone", "dcf77", undefined, sampleRate);
      const context = contexts[contexts.length - 1]!;
      expect(validHarmonics("dcf77", sampleRate).length).toBeGreaterThan(0);
      expect(getTransmitter().active?.baseHz).toBeCloseTo(profile.baseHz, 5);
      expect(context.oscillator.frequency.value).toBeCloseTo(profile.baseHz, 5);
      expect(getTransmitter().sampleRate).toBe(sampleRate);

      if (!document.querySelector("#harmonic")) {
        document.querySelector<HTMLButtonElement>("#advanced")!.click();
        await waitFor(() => document.querySelector("#harmonic") !== null);
      }
      const toneText = [...document.querySelectorAll(".spec div")].map((row) => row.textContent ?? "").join(" ");
      expect(toneText).toContain(`harmonic ${profile.harmonic}`);
      expect(toneText).toContain(formatHz(profile.baseHz));
      expect(document.querySelector<HTMLSelectElement>("#harmonic")?.value).toBe(String(profile.harmonic));
      document.querySelector<HTMLButtonElement>("[data-close]")?.click();
      if (!window.matchMedia("(min-width: 1024px)").matches) {
        await waitFor(() => document.querySelector("#harmonic") === null);
      }

      document.querySelector<HTMLButtonElement>("#toggle")!.click();
      await waitFor(() => !getTransmitter().running);
    }
  });

  it("shows the unsupported-device message when no harmonic fits the sample rate", async () => {
    forcedSampleRate = 8000;
    expect(validHarmonics("dcf77", 8000)).toEqual([]);
    document.querySelector<HTMLButtonElement>("#toggle")!.click();
    await waitFor(() => (document.querySelector("#status-live")?.textContent ?? "").includes("usable harmonic"));
    expect(getTransmitter().running).toBe(false);
    expect(document.querySelector("#status-live")?.textContent).toContain("This audio device cannot play a usable harmonic for the selected station.");
    expect(document.querySelector("#toggle")?.textContent).toContain("START AUDIO SYNC");
  });

  it("clamps manual offset entry to ±5000 ms in state, URL, and the input", async () => {
    forcedSampleRate = 48000;
    if (!document.querySelector("#offset")) {
      document.querySelector<HTMLButtonElement>("#advanced")!.click();
      await waitFor(() => document.querySelector("#offset") !== null);
    }
    const input = document.querySelector<HTMLInputElement>("#offset")!;

    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(input.value).toBe("");
    input.value = "-5";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(input.value).toBe("-5");
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(input.value).toBe("-5");
    expect(window.location.search).toContain("offset=-5");

    input.value = "6000";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(input.value).toBe("5000");
    expect(window.location.search).toContain("offset=5000");
    expect(window.location.search).not.toContain("offset=6000");

    input.value = "-9000";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(input.value).toBe("-5000");
    expect(window.location.search).toContain("offset=-5000");
    expect(window.location.search).not.toContain("offset=-9000");

    document.querySelector<HTMLButtonElement>("[data-close]")?.click();
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      await waitFor(() => document.querySelector("#offset") === null);
    }
  });

  it("restarts live audio at most once when change and blur commit the same offset", async () => {
    forcedSampleRate = 48000;
    document.querySelector<HTMLButtonElement>("#toggle")!.click();
    await waitFor(() => getTransmitter().running);
    const before = contexts.length;
    if (!document.querySelector("#offset")) {
      document.querySelector<HTMLButtonElement>("#advanced")!.click();
      await waitFor(() => document.querySelector("#offset") !== null);
    }
    const input = document.querySelector<HTMLInputElement>("#offset")!;
    input.value = "25";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.dispatchEvent(new Event("blur", { bubbles: true }));
    await waitFor(() => getTransmitter().running && getTransmitter().active?.offsetMs === 25);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(contexts.length - before).toBeLessThanOrEqual(1);
    expect(contexts.length - before).toBeGreaterThan(0);
    document.querySelector<HTMLButtonElement>("[data-close]")?.click();
    document.querySelector<HTMLButtonElement>("#toggle")!.click();
    await waitFor(() => !getTransmitter().running);
  });
});
