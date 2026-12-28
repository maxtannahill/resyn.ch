/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildInstructions } from "../src/instructions";
import { resolveRecommendation } from "../src/recommend";
import { locationForZone, zoneOf } from "../src/locations";
import { readFileSync } from "node:fs";
import { watchById } from "../src/watches";

const styles = readFileSync("src/styles.css", "utf8");

class FakeParam {
  value = 0;
  setValueAtTime(value: number): void {
    this.value = value;
  }
  cancelScheduledValues(): void {}
}

function installAudio(): void {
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
      createGain() { return { gain: new FakeParam(), connect() {}, disconnect() {} }; }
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
}

function stubMatchMedia(desktop: boolean) {
  const listeners = new Map<string, Set<(event: MediaQueryListEvent) => void>>();
  const state = { desktop };
  window.matchMedia = ((query: string) => {
    const matches = query.includes("min-width: 1024px")
      ? state.desktop
      : query.includes("pointer: fine")
        ? state.desktop
        : false;
    const list = {
      matches,
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        const set = listeners.get(query) ?? new Set();
        set.add(listener);
        listeners.set(query, set);
      },
      removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        listeners.get(query)?.delete(listener);
      },
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    };
    return list as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
  return {
    setDesktop(next: boolean) {
      state.desktop = next;
      for (const [query, set] of listeners) {
        const matches = query.includes("min-width: 1024px") ? next : false;
        for (const listener of set) listener({ matches, media: query } as MediaQueryListEvent);
      }
    },
  };
}

function nmea(body: string): string {
  let crc = 0;
  for (const char of body) crc ^= char.charCodeAt(0);
  return `$${body}*${crc.toString(16).toUpperCase().padStart(2, "0")}`;
}

function installHangingSerial(): void {
  Object.defineProperty(navigator, "serial", {
    configurable: true,
    value: {
      requestPort: async () => ({
        readable: new ReadableStream<Uint8Array>({
          pull() {
            return new Promise(() => undefined);
          },
        }),
        open: async () => undefined,
        close: async () => undefined,
      }),
    },
  });
}

function installFinishingSerial(): void {
  const start = new Date();
  const date = `${String(start.getUTCDate()).padStart(2, "0")}${String(start.getUTCMonth() + 1).padStart(2, "0")}${String(start.getUTCFullYear()).slice(-2)}`;
  const lines = [0, 1, 2, 3, 4].map((index) => {
    const stamp = new Date(start.getTime() + index * 1000);
    const time = `${String(stamp.getUTCHours()).padStart(2, "0")}${String(stamp.getUTCMinutes()).padStart(2, "0")}${String(stamp.getUTCSeconds()).padStart(2, "0")}.00`;
    return nmea(`GNRMC,${time},A,4807.038,N,01131.000,E,0.0,0.0,${date},0.0,W`);
  });
  let index = 0;
  Object.defineProperty(navigator, "serial", {
    configurable: true,
    value: {
      requestPort: async () => ({
        readable: new ReadableStream<Uint8Array>({
          async pull(controller) {
            if (index >= lines.length) {
              controller.close();
              return;
            }
            if (index > 0) await new Promise((resolve) => setTimeout(resolve, 1000));
            controller.enqueue(new TextEncoder().encode(`${lines[index]}\r\n`));
            index += 1;
          },
        }),
        open: async () => undefined,
        close: async () => undefined,
      }),
    },
  });
}

function installErrorSerial(): void {
  Object.defineProperty(navigator, "serial", {
    configurable: true,
    value: {
      requestPort: async () => {
        throw new Error("USB GPS port failed");
      },
    },
  });
}

async function mount(search: string) {
  document.body.innerHTML = `<div id="app"></div>`;
  window.history.replaceState({}, "", search);
  installAudio();
  const main = await import("../src/main");
  main.mountApp();
  return main;
}

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("v1.1 review remediations", () => {
  it("shows a clickable drawer backdrop on mobile and closes Signal Details", async () => {
    stubMatchMedia(false);
    const main = await mount("/?device=phone&loc=Europe/Berlin");
    document.querySelector<HTMLButtonElement>("#advanced")!.click();
    const backdrop = document.querySelector<HTMLElement>(".drawer-backdrop");
    expect(main.getOpenSheet()).toBe("signal");
    expect(backdrop).toBeTruthy();
    expect(backdrop?.closest("main.screen.signal-open")).toBeTruthy();
    expect(getComputedStyle(backdrop!).display).not.toBe("none");
    backdrop!.click();
    expect(main.getOpenSheet()).toBeNull();
    expect(document.querySelector(".drawer-backdrop")).toBeNull();
  });

  it("opens a full-screen mobile Signal Details modal with a pinned header and scroll body", async () => {
    stubMatchMedia(false);
    await mount("/?device=phone&loc=Europe/Berlin");
    document.querySelector<HTMLButtonElement>("#advanced")!.click();
    const shell = document.querySelector<HTMLElement>(".drawer-shell.signal-open");
    expect(shell).toBeTruthy();
    expect(shell?.querySelector(".drawer-head")).toBeTruthy();
    expect(shell?.querySelector(".drawer-body")).toBeTruthy();
    expect(shell?.querySelector(".drawer-main .cal-card")).toBeTruthy();
    expect(shell?.querySelector(".drawer-body .steps-rail")).toBeTruthy();
    expect(document.querySelector(".drawer-backdrop")).toBeTruthy();
    expect(shell?.querySelector(".details-card > .micro")?.textContent).toBe("SIGNAL DETAILS");
    expect(shell?.querySelector("#station")).toBeTruthy();
    expect(shell?.querySelector("#harmonic")).toBeTruthy();
    expect(shell?.querySelector("#wave")).toBeTruthy();
    expect([...shell!.querySelectorAll(".spec dt")].map((node) => node.textContent)).toEqual([
      "STATION", "CARRIER", "TONE", "TIME", "CITY", "SEASON",
    ]);
    expect(shell?.textContent?.match(/Starts with sync/g)?.length).toBe(1);
    expect(shell?.querySelector("#bits-summary")).toBeNull();
    expect(shell?.querySelector(".cal-card > .micro")?.textContent).toBe("CALIBRATION");
    expect(shell?.querySelector(".gps-calibrate-row")).toBeTruthy();
    expect(styles).toMatch(/@media \(max-width: 1023px\) \{\s*\.gps-calibrate-row,\s*\.gps-hint \{\s*display: none;/);
    expect(document.querySelector<HTMLSelectElement>("#gps-baud")?.disabled).toBe(true);
  });

  it("clears an open mobile Signal Details sheet when the layout becomes desktop", async () => {
    const media = stubMatchMedia(false);
    const main = await mount("/?device=phone&loc=Europe/Berlin");
    document.querySelector<HTMLButtonElement>("#advanced")!.click();
    expect(main.getOpenSheet()).toBe("signal");
    media.setDesktop(true);
    expect(main.getOpenSheet()).toBeNull();
    expect(document.querySelector(".screen")?.classList.contains("signal-open")).toBe(false);
  });

  it("treats a click on the already-active recommended station pill as a no-op", async () => {
    stubMatchMedia(true);
    await mount("/?device=desktop&loc=Europe/Berlin&harmonic=5");
    const active = document.querySelector<HTMLButtonElement>(".station-pill.on");
    expect(active?.dataset.station).toBe("dcf77");
    const before = window.location.search;
    active!.click();
    expect(window.location.search).toBe(before);
    expect(window.location.search).toContain("harmonic=5");
    expect(window.location.search).not.toContain("station=");
  });

  it("moves focus to Signal Details when resizing from desktop deck controls to mobile", async () => {
    const media = stubMatchMedia(true);
    await mount("/?device=desktop&loc=Europe/Berlin");
    const station = document.querySelector<HTMLSelectElement>("#station");
    expect(station).toBeTruthy();
    station!.focus();
    expect(document.activeElement?.id).toBe("station");
    media.setDesktop(false);
    expect(document.activeElement?.id).toBe("advanced");
  });

  it("moves focus from the hidden Signal Details toggle to a visible desktop control", async () => {
    const media = stubMatchMedia(false);
    await mount("/?device=phone&loc=Europe/Berlin");
    const advanced = document.querySelector<HTMLButtonElement>("#advanced");
    expect(advanced).toBeTruthy();
    advanced!.focus();
    expect(document.activeElement?.id).toBe("advanced");
    media.setDesktop(true);
    const focused = document.activeElement as HTMLElement | null;
    expect(focused?.id).not.toBe("advanced");
    expect(focused?.id).toBe("calibrate");
    expect(focused).toBeTruthy();
    const style = getComputedStyle(focused!);
    expect(style.display).not.toBe("none");
    expect(style.visibility).not.toBe("hidden");
  });

  it("enables the baud selector when Web Serial is present", async () => {
    stubMatchMedia(true);
    Object.defineProperty(navigator, "serial", {
      configurable: true,
      value: { requestPort: async () => undefined },
    });
    await mount("/?device=desktop&loc=Europe/Berlin");
    expect(document.querySelector<HTMLSelectElement>("#gps-baud")?.disabled).toBe(false);
    expect(document.querySelector<HTMLButtonElement>("#calibrate-gps")?.disabled).toBe(false);
    expect(document.querySelector(".cal-card > .micro")?.textContent).toBe("CALIBRATION");
    expect(document.querySelector(".place-full")?.textContent).toBe("Berlin, Germany");
  });

  it("turns Calibrate Clock into an active cancel button and restores the previous status", async () => {
    stubMatchMedia(true);
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      });
    }));
    vi.stubGlobal("fetch", fetchMock);
    await mount("/?device=desktop&loc=Europe/Berlin");
    const calibrate = document.querySelector<HTMLButtonElement>("#calibrate");
    expect(calibrate?.disabled).toBe(false);
    expect(document.querySelector("#calibrate-status")?.textContent).toBe("Device clock");
    calibrate!.click();
    await vi.waitFor(() => {
      const button = document.querySelector<HTMLButtonElement>("#calibrate");
      expect(button?.disabled).toBe(false);
      expect(button?.textContent).toContain("CANCEL");
    });
    expect(document.querySelector<HTMLButtonElement>("#calibrate-gps")?.disabled).toBe(true);
    document.querySelector<HTMLButtonElement>("#calibrate")!.click();
    await vi.waitFor(() => {
      expect(document.querySelector("#calibrate-status")?.textContent).toBe("Device clock");
      expect(document.querySelector("#calibrate")?.textContent).toContain("CLOCK");
    });
    expect(document.querySelector<HTMLButtonElement>("#calibrate")?.disabled).toBe(false);
  });

  it("keeps scrollbar gutters on the portrait modal body and landscape steps column", () => {
    expect(styles).toMatch(/\.screen\.signal-open \.drawer-body \{[\s\S]*padding-right: 14px;[\s\S]*scrollbar-gutter: stable;/);
    expect(styles).toMatch(/\.screen\.signal-open \.steps-rail \{[\s\S]*padding: 0 14px 0 8px;[\s\S]*scrollbar-gutter: stable;/);
    expect(styles).toMatch(/\.cal-card \{\s*display: flex;\s*flex-direction: column;\s*gap: var\(--space-section\);/);
  });

  it("fits the full desktop world map and aligns the calibration control grid", async () => {
    stubMatchMedia(true);
    await mount("/?device=desktop&loc=Europe/Berlin");
    expect(document.querySelector(".world-map")?.getAttribute("preserveAspectRatio")).toBe("xMidYMid meet");
    expect(styles).toMatch(/grid-template-columns: minmax\(0, 39fr\) minmax\(0, 30\.5fr\) minmax\(0, 30\.5fr\) minmax\(214px, 232px\);/);
    expect(styles).toMatch(/\.calibrate-row,\s*\.gps-calibrate-row \{\s*grid-template-columns: minmax\(0, 1fr\) 104px;/);
    expect(document.querySelector("#calibrate-gps")?.classList.contains("gps-btn")).toBe(true);
    expect(document.querySelector(".gps-baud span")?.textContent).toBe("Baud");
  });

  it("renders the Full Steps badge from the actual step count", async () => {
    stubMatchMedia(true);
    await mount("/?device=desktop&loc=Asia/Kolkata&watch=citizen-at8020-54l");
    const watch = watchById("citizen-at8020-54l");
    const place = locationForZone("Asia/Kolkata");
    const rec = resolveRecommendation("desktop", zoneOf("Asia/Kolkata"), watch.id, place.name, false, undefined, undefined, 48000, new Date(), undefined);
    const steps = buildInstructions({
      device: "desktop",
      watch,
      station: rec.station,
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
      locationName: place.name,
      timeZone: zoneOf("Asia/Kolkata"),
      unsupportedHomeOffset: rec.unsupportedHomeOffset,
      date: new Date(),
    });
    expect(steps.length).toBeGreaterThan(5);
    expect(document.querySelector(".steps-pill")?.textContent).toBe(`1–${steps.length}`);
    expect(document.querySelectorAll(".full-steps li").length).toBe(steps.length);
  });

  it("keeps dialog close buttons addressable and restores focus across the desktop breakpoint", async () => {
    const media = stubMatchMedia(false);
    await mount("/?device=phone&loc=Europe/Berlin");
    document.querySelector<HTMLButtonElement>("#advanced")!.click();
    const closeDetails = document.querySelector<HTMLButtonElement>("#close-details");
    expect(closeDetails).toBeTruthy();
    closeDetails!.focus();
    expect(document.activeElement?.id).toBe("close-details");
    media.setDesktop(true);
    expect(document.activeElement?.id).toBe("calibrate");

    media.setDesktop(false);
    document.querySelector<HTMLButtonElement>("#pick-watch")!.click();
    expect(document.querySelector("#close-watch")).toBeTruthy();
    document.querySelector<HTMLButtonElement>("#close-watch")!.focus();
    document.querySelector<HTMLButtonElement>("[data-device='computer']")?.click();
    expect(document.activeElement?.id).toBe("close-watch");

    document.querySelector<HTMLButtonElement>("#close-watch")!.click();
    document.querySelector<HTMLButtonElement>("#pick-place")!.click();
    expect(document.querySelector("#close-place")).toBeTruthy();
    document.querySelector<HTMLInputElement>("#location-search")!.focus();
    document.querySelector<HTMLButtonElement>("[data-device='phone']")?.click();
    expect(["location-search", "close-place"]).toContain(document.activeElement?.id);
    expect(document.activeElement).not.toBe(document.body);
  });

  it("moves Tab focus back into an open dialog when focus is outside it", async () => {
    stubMatchMedia(false);
    await mount("/?device=phone&loc=Europe/Berlin");
    document.querySelector<HTMLButtonElement>("#advanced")!.click();
    const panel = document.querySelector<HTMLElement>(".drawer-shell.signal-open");
    expect(panel).toBeTruthy();
    document.body.focus();
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    window.dispatchEvent(tab);
    expect(panel!.contains(document.activeElement)).toBe(true);
    document.body.focus();
    const shiftTab = new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(shiftTab);
    expect(panel!.contains(document.activeElement)).toBe(true);
  });

  it("moves USB GPS focus to Cancel and restores it to the GPS button", async () => {
    stubMatchMedia(true);
    Object.defineProperty(navigator, "serial", {
      configurable: true,
      value: {
        requestPort: async () => ({
          readable: new ReadableStream<Uint8Array>({
            pull() {
              return new Promise(() => undefined);
            },
          }),
          open: async () => undefined,
          close: async () => undefined,
        }),
      },
    });
    await mount("/?device=desktop&loc=Europe/Berlin");
    const gps = document.querySelector<HTMLButtonElement>("#calibrate-gps");
    expect(gps?.disabled).toBe(false);
    gps!.focus();
    gps!.click();
    await vi.waitFor(() => {
      expect(document.querySelector("#calibrate-gps-cancel")).toBeTruthy();
      expect(document.activeElement?.id).toBe("calibrate-gps-cancel");
    });
    document.querySelector<HTMLButtonElement>("#calibrate-gps-cancel")!.click();
    await vi.waitFor(() => {
      expect(document.querySelector("#calibrate-gps-cancel")).toBeNull();
      expect(document.activeElement?.id).toBe("calibrate-gps");
    });
  });

  it("keeps the offline pill beside the brand and gives the gain slider a focus ring", async () => {
    stubMatchMedia(true);
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    await mount("/?device=desktop&loc=Europe/Berlin");
    window.dispatchEvent(new Event("offline"));
    const brand = document.querySelector(".top-brand");
    expect(brand?.querySelector(".home-link")).toBeTruthy();
    expect(brand?.querySelector(".offline-pill")).toBeTruthy();
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    expect(styles).toMatch(/\.top-brand \{\s*display: flex;\s*align-items: center;\s*gap: 8px;/);
    expect(styles).toMatch(/\.gain-label input\[type="range"\]:focus-visible \{\s*outline: 2px solid var\(--amber\);\s*outline-offset: 2px;/);
  });

  it("does not steal focus to Cancel GPS during an unrelated re-render", async () => {
    stubMatchMedia(true);
    installHangingSerial();
    await mount("/?device=desktop&loc=Europe/Berlin");
    document.querySelector<HTMLButtonElement>("#calibrate-gps")!.click();
    await vi.waitFor(() => expect(document.querySelector("#calibrate-gps-cancel")).toBeTruthy());
    const wave = document.querySelector<HTMLSelectElement>("#wave");
    expect(wave).toBeTruthy();
    wave!.focus();
    wave!.value = wave!.value === "square" ? "sawtooth" : "square";
    wave!.dispatchEvent(new Event("change", { bubbles: true }));
    expect(document.activeElement?.id).toBe("wave");
    const station = document.querySelector<HTMLSelectElement>("#station");
    station!.focus();
    station!.dispatchEvent(new Event("change", { bubbles: true }));
    expect(document.activeElement?.id).toBe("station");
  });

  it("falls back to a visible mobile control when GPS focus is hidden by a resize", async () => {
    const media = stubMatchMedia(true);
    installHangingSerial();
    await mount("/?device=desktop&loc=Europe/Berlin");
    document.querySelector<HTMLButtonElement>("#calibrate-gps")!.focus();
    media.setDesktop(false);
    expect(document.activeElement).not.toBe(document.body);
    expect(["advanced", "toggle"]).toContain(document.activeElement?.id);

    media.setDesktop(true);
    const gps = document.querySelector<HTMLButtonElement>("#calibrate-gps");
    gps!.focus();
    gps!.click();
    await vi.waitFor(() => expect(document.activeElement?.id).toBe("calibrate-gps-cancel"));
    media.setDesktop(false);
    expect(document.activeElement).not.toBe(document.body);
    expect(["advanced", "toggle"]).toContain(document.activeElement?.id);
  });

  it("restores GPS button focus after USB GPS finish and error", async () => {
    stubMatchMedia(true);
    installFinishingSerial();
    await mount("/?device=desktop&loc=Europe/Berlin");
    const gps = document.querySelector<HTMLButtonElement>("#calibrate-gps");
    gps!.focus();
    gps!.click();
    await vi.waitFor(() => {
      expect(document.querySelector("#calibrate-status")?.textContent ?? "").toContain("USB GPS");
      expect(document.activeElement?.id).toBe("calibrate-gps");
    }, 8000);

    vi.resetModules();
    installErrorSerial();
    await mount("/?device=desktop&loc=Europe/Berlin");
    const again = document.querySelector<HTMLButtonElement>("#calibrate-gps");
    again!.focus();
    again!.click();
    await vi.waitFor(() => {
      expect(document.querySelector("#calibrate-gps-cancel")).toBeNull();
      expect(document.querySelector<HTMLButtonElement>("#calibrate-gps")?.disabled).toBe(false);
      expect(document.activeElement?.id).toBe("calibrate-gps");
    });
  }, 15000);

  it("preserves focus on a desktop station pill and the mobile Boost button", async () => {
    stubMatchMedia(true);
    await mount("/?device=desktop&loc=Europe/Berlin");
    const pill = [...document.querySelectorAll<HTMLButtonElement>(".station-pill")].find((button) => !button.disabled && !button.classList.contains("on"));
    expect(pill).toBeTruthy();
    pill!.focus();
    pill!.click();
    expect(document.activeElement?.id).toBe(pill!.id);

    vi.resetModules();
    stubMatchMedia(false);
    await mount("/?device=phone&loc=Europe/Berlin");
    const boost = document.querySelector<HTMLButtonElement>("#boost");
    expect(boost).toBeTruthy();
    expect(boost!.disabled).toBe(false);
    boost!.focus();
    boost!.click();
    expect(document.activeElement?.id).toBe("boost");
  });

  it("does not leak toggle focus restoration into a later device re-render", async () => {
    stubMatchMedia(true);
    await mount("/?device=desktop&loc=Europe/Berlin");
    const toggle = document.querySelector<HTMLButtonElement>("#toggle");
    toggle!.focus();
    toggle!.click();
    await vi.waitFor(() => expect(document.querySelector("#toggle")).toBeTruthy());
    const phone = document.querySelector<HTMLButtonElement>("[data-device='phone']");
    phone!.focus();
    phone!.click();
    expect(document.activeElement?.id).not.toBe("toggle");
  });

  it("moves station-pill focus to a visible mobile control after shrinking below 1024px", async () => {
    const media = stubMatchMedia(true);
    await mount("/?device=desktop&loc=Europe/Berlin");
    const pill = document.querySelector<HTMLButtonElement>("#station-pill-dcf77");
    expect(pill).toBeTruthy();
    pill!.focus();
    media.setDesktop(false);
    expect(document.activeElement).not.toBe(document.body);
    expect(["advanced", "toggle"]).toContain(document.activeElement?.id);
  });

  it("does not restore focus after a deliberate blur on a later render or resize", async () => {
    const media = stubMatchMedia(true);
    await mount("/?device=desktop&loc=Europe/Berlin");
    const pill = document.querySelector<HTMLButtonElement>("#station-pill-dcf77");
    pill!.focus();
    pill!.blur();
    expect(document.activeElement).toBe(document.body);
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    window.dispatchEvent(new Event("offline"));
    expect(document.activeElement).toBe(document.body);
    media.setDesktop(false);
    expect(document.activeElement).toBe(document.body);
    expect(document.activeElement?.id).not.toBe("advanced");
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  });

  it("moves focus off the disabled Reset button after calibration reset", async () => {
    stubMatchMedia(true);
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const now = new Date();
      if (String(input).includes("timeapi.io")) {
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
      if (init?.method === "HEAD") {
        return new Response(null, { status: 200, headers: { Date: now.toUTCString() } });
      }
      return new Response(now.toISOString(), { status: 200 });
    });
    await mount("/?device=desktop&loc=Europe/Berlin");
    document.querySelector<HTMLButtonElement>("#calibrate")!.click();
    await vi.waitFor(() => expect(document.querySelector("#calibrate-status")?.textContent ?? "").toContain("Calibrated:"), 8000);
    const reset = document.querySelector<HTMLButtonElement>("#calibrate-reset");
    expect(reset?.disabled).toBe(false);
    reset!.focus();
    reset!.click();
    expect(document.querySelector<HTMLButtonElement>("#calibrate-reset")?.disabled).toBe(true);
    expect(document.activeElement?.id).toBe("calibrate");
  }, 15000);

  it("anchors the desktop watch and place pickers and keeps the mobile sheet", async () => {
    const media = stubMatchMedia(true);
    await mount("/?device=desktop&loc=Europe/Berlin");
    const watchPill = document.querySelector<HTMLButtonElement>("#pick-watch")!;
    watchPill.getBoundingClientRect = () => ({
      x: 40, y: 120, top: 120, left: 40, bottom: 168, right: 280, width: 240, height: 48, toJSON() { return {}; },
    });
    watchPill.click();
    const sheet = document.querySelector<HTMLElement>("#sheet-root .sheet");
    const panel = document.querySelector<HTMLElement>("#sheet-root .sheet-panel");
    expect(sheet?.classList.contains("picker-popover")).toBe(true);
    expect(panel?.style.width).toBe("420px");
    expect(Number.parseInt(panel?.style.left ?? "", 10)).toBeGreaterThanOrEqual(12);
    expect(Number.parseInt(panel?.style.left ?? "", 10) + 420).toBeLessThanOrEqual(window.innerWidth - 12);
    expect(Number.parseInt(panel?.style.top ?? "", 10)).toBe(176);
    watchPill.getBoundingClientRect = () => ({
      x: 40, y: window.innerHeight - 70, top: window.innerHeight - 70, left: 40, bottom: window.innerHeight - 22, right: 280, width: 240, height: 48, toJSON() { return {}; },
    });
    window.dispatchEvent(new Event("resize"));
    const flipped = document.querySelector<HTMLElement>("#sheet-root .sheet-panel");
    const flippedTop = Number.parseInt(flipped?.style.top ?? "", 10);
    const flippedHeight = flipped?.offsetHeight || Number.parseInt(flipped?.style.maxHeight ?? "", 10);
    expect(flippedTop).toBeGreaterThanOrEqual(12);
    expect(flippedTop + flippedHeight).toBeLessThanOrEqual(window.innerHeight - 70 - 8 + 1);
    const search = document.querySelector<HTMLInputElement>("#watch-search")!;
    search.value = "zzzz-no-watch";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    const filtered = document.querySelector<HTMLElement>("#sheet-root .sheet-panel");
    const filteredTop = Number.parseInt(filtered?.style.top ?? "", 10);
    const filteredHeight = filtered?.offsetHeight || Number.parseInt(filtered?.style.maxHeight ?? "", 10);
    expect(filteredTop).toBeGreaterThanOrEqual(12);
    expect(filteredTop + filteredHeight).toBeLessThanOrEqual(window.innerHeight - 70 - 8 + 1);
    expect(Number.parseInt(panel?.style.maxHeight ?? "", 10)).toBeGreaterThan(0);
    expect(Number.parseInt(panel?.style.maxHeight ?? "", 10)).toBeLessThanOrEqual(Math.round(window.innerHeight * 0.6));
    expect(styles).toMatch(/\.sheet\.picker-popover \{\s*background: rgba\(0, 0, 0, 0\.08\);/);

    document.querySelector<HTMLElement>("#sheet-root .sheet")!.click();
    expect(document.querySelector("#sheet-root .sheet")).toBeNull();
    expect(document.activeElement?.id).toBe("pick-watch");

    document.querySelector<HTMLButtonElement>("#pick-place")!.click();
    expect(document.querySelector("#sheet-root .sheet")?.classList.contains("picker-popover")).toBe(true);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.querySelector("#sheet-root .sheet")).toBeNull();
    expect(document.activeElement?.id).toBe("pick-place");

    document.querySelector<HTMLButtonElement>("#pick-watch")!.click();
    document.querySelector<HTMLInputElement>("#watch-search")!.focus();
    media.setDesktop(false);
    const mobileSheet = document.querySelector<HTMLElement>("#sheet-root .sheet");
    const mobilePanel = document.querySelector<HTMLElement>("#sheet-root .sheet-panel");
    expect(mobileSheet?.classList.contains("picker-popover")).toBe(false);
    expect(mobilePanel?.style.top).toBe("");
    expect(mobilePanel?.style.left).toBe("");
    expect(mobilePanel?.style.maxHeight).toBe("");
    expect(document.activeElement?.id).toBe("watch-search");

    media.setDesktop(true);
    expect(document.querySelector("#sheet-root .sheet")?.classList.contains("picker-popover")).toBe(true);
    expect(document.querySelector<HTMLElement>("#sheet-root .sheet-panel")?.style.left).toBeTruthy();
  });

  it("keeps the custom chevron on every select, including Manual Overrides", () => {
    const blocks = [...styles.matchAll(/([^{}]+)\{([^{}]+)\}/g)];
    for (const [, selector, body] of blocks) {
      if (!/(^|,)\s*[^,{]*select\b/.test(selector ?? "")) continue;
      expect(body, selector).not.toMatch(/(^|;)\s*background\s*:/);
      const padding = body?.match(/(^|;)\s*padding\s*:\s*([^;]+)/);
      if (padding) {
        const parts = padding[2]!.trim().split(/\s+/);
        const right = parts.length === 1 ? parts[0] : parts.length === 2 || parts.length === 3 ? parts[1] : parts[1];
        expect(Number.parseInt(right ?? "0", 10), selector).toBeGreaterThanOrEqual(26);
      }
    }
    expect(styles).toMatch(/\.advanced-grid select \{[^}]*background-color:\s*#050505;/);
    expect(styles).toMatch(/\.advanced-grid select \{[^}]*padding:\s*10px 28px 10px 10px;/);
    expect(styles).toMatch(/select,\s*\.advanced-grid select,\s*\.gps-baud select \{\s*background-image:\s*url\("data:image\/svg\+xml,/);
  });

  it("keeps the three desktop amber buttons on one type and icon scale", () => {
    expect(styles).not.toMatch(/@media \(min-width: 1024px\) and \(max-width: 1279px\) \{[\s\S]*\.gps-btn \{ font-size: 10px; letter-spacing: 0\.06em; padding: 0 8px; \}/);
    expect(styles).not.toMatch(/@media \(min-width: 1024px\) and \(max-width: 1279px\) \{[\s\S]*\.sync-label \{ font-size: 11px; letter-spacing: 0\.08em; \}/);
    expect(styles).toMatch(/\.sync,\s*\.gps-btn \{\s*height: 42px;\s*padding: 0 12px;\s*font-size: 12px;\s*font-weight: 700;\s*letter-spacing: 0\.1em;/);
    expect(styles).toMatch(/\.sync-icon,\s*\.usb-icon \{\s*width: 14px;\s*height: 14px;\s*flex: 0 0 14px;/);
    expect(styles).toMatch(/\.sync-label,\s*\.gps-btn,\s*\.gps-btn span \{[\s\S]*font-size: 12px;[\s\S]*letter-spacing: 0\.1em;/);
  });

  it("moves mobile Signal Details focus off a disabled Reset button", async () => {
    stubMatchMedia(false);
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const now = new Date();
      if (String(input).includes("timeapi.io")) {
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
      if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { Date: now.toUTCString() } });
      return new Response(now.toISOString(), { status: 200 });
    });
    await mount("/?device=phone&loc=Europe/Berlin");
    document.querySelector<HTMLButtonElement>("#advanced")!.click();
    document.querySelector<HTMLButtonElement>("#calibrate")!.click();
    await vi.waitFor(() => expect(document.querySelector("#calibrate-status")?.textContent ?? "").toContain("Calibrated:"), 8000);
    const reset = document.querySelector<HTMLButtonElement>("#calibrate-reset");
    expect(reset?.disabled).toBe(false);
    reset!.focus();
    reset!.click();
    expect(document.querySelector<HTMLButtonElement>("#calibrate-reset")?.disabled).toBe(true);
    expect(document.activeElement?.id).toBe("calibrate");
    expect(document.activeElement).not.toBe(document.body);
  }, 15000);

  it("keeps calibration steps scrollable and places mobile map chips apart", () => {
    expect(styles).toMatch(/\.deck-card\.cal-card \{\s*overflow-x: hidden;\s*overflow-y: auto;\s*scrollbar-gutter: stable;/);
    expect(styles.indexOf(".deck-card.cal-card")).toBeGreaterThan(styles.indexOf(".deck-card {"));
    expect(styles).toMatch(/@media \(min-width: 1024px\) and \(max-height: 820px\) \{[\s\S]*\.screen \{[\s\S]*overflow-y: auto;[\s\S]*grid-template-rows: auto minmax\(380px, 1fr\) minmax\(248px, auto\);/);
    expect(styles).toMatch(/@media \(min-width: 1024px\) and \(max-height: 820px\) \{[\s\S]*\.map-panel \{ min-height: 280px; \}/);
    expect(styles).toMatch(/@media \(min-width: 1024px\) and \(max-height: 820px\) \{[\s\S]*\.route-chips \{[\s\S]*flex-direction: column;[\s\S]*right: auto;/);
    expect(styles).not.toMatch(/@media \(min-width: 1024px\) and \(max-height: 820px\) \{[\s\S]*\.route-chips \{[\s\S]*flex-direction: row;/);
    expect(styles).not.toMatch(/@media \(min-width: 1024px\) and \(max-height: 820px\) \{[\s\S]*\.route-chips \{[\s\S]*right: 8px;/);
    expect(styles).toMatch(/@media \(max-width: 1023px\) \{[\s\S]*\.route-chip:first-child \{ top: 0; \}/);
    expect(styles).toMatch(/\.route-chip\.watch-city \{ bottom: 0; \}/);
  });
});
