import { afterEach, describe, expect, it, vi } from "vitest";
import {
  calibrateClock,
  calibrationInFlight,
  formatCalibration,
  midpointOffset,
  PRIMARY_TIME_URL,
  rejectOutliers,
  SECONDARY_TIME_URL,
  summariseSamples,
  type CalibrationSample,
} from "../src/calibration";
import { PREFS_KEY, readPrefs, resolveConfig, writePrefs } from "../src/prefs";
import { parseConfig } from "../src/urlState";

const defaults = { device: "desktop" as const, loc: "UTC", watch: "citizen-at8020-54l" };

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem(key: string) {
      return data[key] ?? null;
    },
    setItem(key: string, value: string) {
      data[key] = value;
    },
    data,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("localStorage preferences", () => {
  it("saves and restores validated watch, place, device, boost, and station", () => {
    const storage = memoryStorage();
    writePrefs({
      device: "phone",
      loc: "Asia/Singapore",
      watch: "citizen-at8020-54l",
      boost: true,
      station: "jjy40",
    }, storage);
    expect(JSON.parse(storage.data[PREFS_KEY]!)).toMatchObject({
      device: "phone",
      loc: "Asia/Singapore",
      watch: "citizen-at8020-54l",
      boost: true,
      station: "jjy40",
    });
    expect(resolveConfig("", defaults, storage)).toMatchObject({
      device: "phone",
      loc: "Asia/Singapore",
      watch: "citizen-at8020-54l",
      boost: true,
      station: "jjy40",
    });
  });

  it("lets URL parameters win over localStorage", () => {
    const storage = memoryStorage();
    writePrefs({
      device: "wired",
      loc: "Asia/Tokyo",
      watch: "generic",
      boost: true,
      station: "jjy40",
    }, storage);
    expect(resolveConfig("?device=phone&loc=Europe/Berlin&watch=citizen-at8020-54l", defaults, storage)).toMatchObject({
      device: "phone",
      loc: "Europe/Berlin",
      watch: "citizen-at8020-54l",
    });
    expect(resolveConfig("?device=phone&loc=Europe/Berlin&watch=citizen-at8020-54l", defaults, storage).boost).toBe(true);
    expect(resolveConfig("?boost=0", defaults, storage).boost).toBeUndefined();
    expect(resolveConfig("?station=dcf77", defaults, storage).station).toBe("dcf77");
  });

  it("falls back to defaults when localStorage is corrupt or invalid", () => {
    const corrupt = memoryStorage({ [PREFS_KEY]: "{not-json" });
    expect(readPrefs(corrupt)).toBeNull();
    expect(resolveConfig("", defaults, corrupt)).toMatchObject(defaults);

    const invalid = memoryStorage({
      [PREFS_KEY]: JSON.stringify({ watch: "nope", loc: "not-a-zone", device: "toaster", station: "gps", boost: "yes" }),
    });
    expect(readPrefs(invalid)).toEqual({});
    expect(resolveConfig("", defaults, invalid)).toMatchObject(defaults);
  });

  it("never throws when localStorage is unavailable", () => {
    const throwing = {
      getItem() {
        throw new Error("denied");
      },
      setItem() {
        throw new Error("denied");
      },
    };
    expect(readPrefs(throwing)).toBeNull();
    expect(() => writePrefs({ ...defaults }, throwing)).not.toThrow();
    expect(resolveConfig("?loc=Asia/Singapore", defaults, throwing).loc).toBe("Asia/Singapore");
    expect(parseConfig("", defaults).loc).toBe("UTC");
  });
});

describe("clock calibration math", () => {
  it("computes request-midpoint offsets", () => {
    expect(midpointOffset(1_000_120, 100, 140, 1_000_000)).toEqual({
      rtt: 40,
      localMidpointMs: 999_980,
      offsetMs: 140,
    });
  });

  it("rejects high-RTT outliers and keeps the lowest samples", () => {
    const samples: CalibrationSample[] = [
      { rtt: 10, offsetMs: 100, quantisationMs: 0, source: "timeapi.io" },
      { rtt: 12, offsetMs: 110, quantisationMs: 0, source: "timeapi.io" },
      { rtt: 11, offsetMs: 90, quantisationMs: 0, source: "timeapi.io" },
      { rtt: 40, offsetMs: 400, quantisationMs: 0, source: "timeapi.io" },
      { rtt: 13, offsetMs: 105, quantisationMs: 0, source: "timeapi.io" },
    ];
    expect(rejectOutliers(samples).map((sample) => sample.rtt)).toEqual([10, 11, 12]);
    expect(summariseSamples(samples)).toMatchObject({
      offsetMs: 100,
      sampleCount: 3,
      source: "timeapi.io",
    });
    expect(summariseSamples(samples).uncertaintyMs).toBe(16);
  });

  it("adds Date-header quantisation to the uncertainty", () => {
    const samples: CalibrationSample[] = [
      { rtt: 20, offsetMs: 50, quantisationMs: 500, source: "HTTP Date" },
      { rtt: 22, offsetMs: 54, quantisationMs: 500, source: "HTTP Date" },
      { rtt: 24, offsetMs: 52, quantisationMs: 500, source: "HTTP Date" },
    ];
    expect(summariseSamples(samples).uncertaintyMs).toBe(513);
    expect(formatCalibration(142, 28)).toBe("Calibrated: +142 ms (±28 ms)");
    expect(formatCalibration(0, 0)).toBe("Device clock");
  });
});

describe("clock calibration network", () => {
  it("falls back from the primary endpoint to the secondary endpoint", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === PRIMARY_TIME_URL) throw new Error("primary down");
      if (url === SECONDARY_TIME_URL) {
        return new Response("2026-12-26T09:21:36.208Z", { status: 200 });
      }
      throw new Error(`unexpected ${url}`);
    });
    const result = await calibrateClock({
      fetch: fetchMock as unknown as typeof fetch,
      online: () => true,
      now: () => Date.parse("2026-12-26T09:21:36.208Z"),
      monotonic: (() => {
        let tick = 0;
        return () => {
          tick += 10;
          return tick;
        };
      })(),
    });
    expect(result.source).toBe("Akamai");
    expect(result.sampleCount).toBeGreaterThan(0);
    expect(fetchMock.mock.calls.some((call) => String(call[0]) === PRIMARY_TIME_URL)).toBe(true);
    expect(fetchMock.mock.calls.some((call) => String(call[0]) === SECONDARY_TIME_URL)).toBe(true);
  });

  it("leaves the clock untouched when offline or the payload is invalid", async () => {
    const fetchMock = vi.fn();
    await expect(calibrateClock({ fetch: fetchMock as unknown as typeof fetch, online: () => false })).rejects.toThrow("network connection");
    expect(fetchMock).not.toHaveBeenCalled();

    const invalid = vi.fn(async () => new Response("not-json", { status: 200, headers: { "content-type": "application/json" } }));
    await expect(calibrateClock({
      fetch: invalid as unknown as typeof fetch,
      online: () => true,
      origin: "https://resyn.ch",
    })).rejects.toThrow("device clock was left unchanged");
  });

  it("uses a same-origin Date fallback with quantisation uncertainty", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === PRIMARY_TIME_URL || url === SECONDARY_TIME_URL) throw new Error("down");
      if (init?.method === "HEAD") {
        return new Response(null, { status: 200, headers: { Date: "Sat, 26 Dec 2026 09:21:36 GMT" } });
      }
      throw new Error(`unexpected ${url}`);
    });
    const result = await calibrateClock({
      fetch: fetchMock as unknown as typeof fetch,
      online: () => true,
      origin: "https://resyn.ch",
      now: () => Date.parse("Sat, 26 Dec 2026 09:21:36 GMT"),
      monotonic: (() => {
        let tick = 0;
        return () => {
          tick += 8;
          return tick;
        };
      })(),
    });
    expect(result.source).toBe("HTTP Date");
    expect(result.uncertaintyMs).toBeGreaterThanOrEqual(500);
  });

  it("runs only one calibration at a time", async () => {
    let calls = 0;
    const fetchMock = vi.fn(async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return new Response(JSON.stringify({
        year: 2026,
        month: 12,
        day: 26,
        hour: 9,
        minute: 21,
        seconds: 36,
        milliSeconds: 200,
      }), { status: 200, headers: { "content-type": "application/json" } });
    });
    const deps = { fetch: fetchMock as unknown as typeof fetch, online: () => true };
    const first = calibrateClock(deps);
    const second = calibrateClock(deps);
    const [a, b] = await Promise.all([first, second]);
    expect(a).toEqual(b);
    expect(calls).toBe(5);
  });

  it("times out a stalled response body and clears the in-flight guard", async () => {
    const stalled = (signal?: AbortSignal) => new Promise<never>((_, reject) => {
      signal?.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      });
    });
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "HEAD") return stalled(init.signal ?? undefined);
      return {
        ok: true,
        status: 200,
        headers: new Headers(),
        json: () => stalled(init?.signal ?? undefined),
        text: () => stalled(init?.signal ?? undefined),
      };
    });
    await expect(calibrateClock({
      fetch: fetchMock as unknown as typeof fetch,
      online: () => true,
      origin: "https://resyn.ch",
      timeoutMs: 40,
    })).rejects.toThrow("timed out");
    expect(calibrationInFlight()).toBe(false);
  });

  it("rejects a pre-aborted calibration without fetching", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn();
    await expect(calibrateClock({
      fetch: fetchMock as unknown as typeof fetch,
      online: () => true,
      signal: controller.signal,
    })).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(calibrationInFlight()).toBe(false);
  });

  it("aborts an in-flight sample fetch and leaves the in-flight guard clear", async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      });
    }));
    const controller = new AbortController();
    const pending = calibrateClock({
      fetch: fetchMock as unknown as typeof fetch,
      online: () => true,
      signal: controller.signal,
      timeoutMs: 5000,
    });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    controller.abort();
    await expect(pending).rejects.toMatchObject({
      name: "AbortError",
      message: "Clock calibration was cancelled. The device clock was left unchanged.",
    });
    expect(calibrationInFlight()).toBe(false);
  });
});
