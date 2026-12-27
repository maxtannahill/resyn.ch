/**
 * @vitest-environment happy-dom
 */
import { beforeAll, describe, expect, it } from "vitest";

describe("v1.1 instrument wiring", () => {
  beforeAll(async () => {
    document.body.innerHTML = `<div id="app"></div>`;
    window.history.replaceState({}, "", "/?device=desktop&loc=Europe/Berlin");
    Object.defineProperty(globalThis, "AudioContext", {
      configurable: true,
      value: class {
        currentTime = 0;
        state = "running";
        sampleRate = 48000;
        destination = { connect() { return this; }, disconnect() {} };
        oscillator = {
          type: "sine",
          frequency: { value: 0 },
          connect() { return this; },
          disconnect() {},
          start() {},
          stop() {},
        };
        resume = async () => undefined;
        close = async () => undefined;
        createOscillator() { return this.oscillator; }
        createGain() { return { gain: { value: 0, setValueAtTime() {}, cancelScheduledValues() {} }, connect() {}, disconnect() {} }; }
        createAnalyser() {
          return {
            fftSize: 2048,
            smoothingTimeConstant: 0,
            connect() {},
            disconnect() {},
            getByteTimeDomainData: (target: Uint8Array) => target.fill(128),
          };
        }
        addEventListener() {}
        removeEventListener() {}
      },
    });
    const main = await import("../src/main");
    main.mountApp();
  });

  it("exposes 4800 baud and a Web Serial fallback hint when serial is absent", () => {
    const baud = document.querySelector<HTMLSelectElement>("#gps-baud");
    expect(baud).toBeTruthy();
    expect([...baud!.options].map((option) => option.value)).toEqual(["4800", "9600", "38400", "115200"]);
    const gps = document.querySelector<HTMLButtonElement>("#calibrate-gps");
    expect(gps).toBeTruthy();
    const serialReady = "serial" in navigator
      && typeof (navigator as Navigator & { serial?: { requestPort?: unknown } }).serial?.requestPort === "function";
    expect(gps!.disabled).toBe(!serialReady);
    expect(baud!.disabled).toBe(!serialReady);
    if (!serialReady) {
      expect(document.body.textContent).toContain("USB GPS requires Web Serial (Desktop Chrome / Edge)");
    }
    expect(document.querySelector(".github-link")).toBeTruthy();
    expect(document.querySelectorAll(".station-pill").length).toBe(6);
    expect(document.querySelector(".full-steps .step-num")?.textContent).toBe("01");
    expect(document.querySelector("#gain")).toBeTruthy();
  });
});
