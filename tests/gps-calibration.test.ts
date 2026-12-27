import { afterEach, describe, expect, it, vi } from "vitest";
import { calibrateClock, calibrationInFlight, PRIMARY_TIME_URL } from "../src/calibration";
import {
  calibrateClockFromGps,
  capSerialBuffer,
  GPS_FIX_TIMEOUT_MS,
  GPS_SERIAL_BUFFER_CAP,
  GPS_BAUD_RATES,
  isGpsBaudRate,
  isSerialPickerCancelled,
  isWebSerialSupported,
  nmeaChecksum,
  nmeaLatencyUncertaintyMs,
  nmeaLineByteLength,
  nmeaTransmissionMs,
  parseNmeaSentence,
  summariseGpsSamples,
  type GpsSample,
  type GpsSerialPort,
} from "../src/gpsCalibration";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function sentence(body: string): string {
  return `$${body}*${nmeaChecksum(body)}`;
}

function utcClock(secondOffset: number): string {
  const total = 36 + secondOffset;
  const minute = 21 + Math.floor(total / 60);
  const second = total % 60;
  return `09${String(minute).padStart(2, "0")}${String(second).padStart(2, "0")}.00`;
}

function rmc(talker: string, time: string, date: string, status: "A" | "V" = "A"): string {
  return sentence(`${talker}RMC,${time},${status},4807.038,N,01131.000,E,0.0,0.0,${date},0.0,W`);
}

function zda(talker: string, time: string, day: string, month: string, year: string): string {
  return sentence(`${talker}ZDA,${time},${day},${month},${year},00,00`);
}

function gga(talker: string, time: string, quality: number | string): string {
  return sentence(`${talker}GGA,${time},4807.038,N,01131.000,E,${quality},08,1.0,10.0,M,0.0,M,,`);
}

function encodeLines(lines: string[], ending: "\n" | "\r\n" = "\r\n"): Uint8Array {
  return new TextEncoder().encode(lines.map((line) => `${line}${ending}`).join(""));
}

function createMockSerial(options: {
  chunks?: Uint8Array[];
  hang?: boolean;
  hangOpen?: boolean;
  requestDelayMs?: number;
  errorAfterChunks?: boolean;
  requestError?: Error;
  onOpen?: (baudRate: number) => void;
}): {
  serial: { requestPort: () => Promise<GpsSerialPort> };
  stats: { cancel: number; releaseLock: number; close: number; open: number; baudRate: number | null };
  finishOpen: () => void;
} {
  const stats = { cancel: 0, releaseLock: 0, close: 0, open: 0, baudRate: null as number | null };
  const chunks = [...(options.chunks ?? [])];
  let finishOpen: () => void = () => undefined;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (options.hang) return new Promise(() => undefined);
      const next = chunks.shift();
      if (next) {
        controller.enqueue(next);
        if (options.errorAfterChunks && chunks.length === 0) {
          controller.error(new Error("USB GPS disconnected"));
        }
        return;
      }
      if (options.errorAfterChunks) {
        controller.error(new Error("USB GPS disconnected"));
        return;
      }
      controller.close();
    },
    cancel() {
      stats.cancel += 1;
    },
  });

  const originalGetReader = stream.getReader.bind(stream);
  stream.getReader = (() => {
    const reader = originalGetReader();
    const originalCancel = reader.cancel.bind(reader);
    const originalRelease = reader.releaseLock.bind(reader);
    reader.cancel = (async (reason?: unknown) => {
      stats.cancel += 1;
      return originalCancel(reason);
    }) as typeof reader.cancel;
    reader.releaseLock = () => {
      stats.releaseLock += 1;
      originalRelease();
    };
    return reader;
  }) as typeof stream.getReader;

  const port: GpsSerialPort = {
    readable: stream,
    async open({ baudRate }) {
      stats.open += 1;
      stats.baudRate = baudRate;
      options.onOpen?.(baudRate);
      if (options.hangOpen) {
        await new Promise<void>((resolve) => {
          finishOpen = resolve;
        });
      }
    },
    async close() {
      stats.close += 1;
    },
  };

  return {
    stats,
    finishOpen: () => finishOpen(),
    serial: {
      async requestPort() {
        if (options.requestError) throw options.requestError;
        if (options.requestDelayMs) {
          await new Promise((resolve) => setTimeout(resolve, options.requestDelayMs));
        }
        return port;
      },
    },
  };
}

function advancingNow(startMs: number, stepMs = 1000): () => number {
  let current = startMs;
  return () => {
    const value = current;
    current += stepMs;
    return value;
  };
}

describe("NMEA parsing", () => {
  it("accepts a valid checksum and rejects a bad checksum or missing prefix", () => {
    const valid = rmc("GP", "092136.00", "261226");
    expect(parseNmeaSentence(valid)?.kind).toBe("RMC");
    expect(parseNmeaSentence(valid.replace(/\*[0-9A-F]{2}$/, "*00"))).toBeNull();
    expect(parseNmeaSentence(valid.slice(1))).toBeNull();
  });

  it("parses multi-constellation RMC and ZDA talkers", () => {
    for (const talker of ["GP", "GN", "GL", "GA", "GB", "BD"]) {
      const rmcParsed = parseNmeaSentence(rmc(talker, "092136.00", "261226"));
      const zdaParsed = parseNmeaSentence(zda(talker, "092136.00", "26", "12", "2026"));
      expect(rmcParsed).toMatchObject({ kind: "RMC", talker, status: "A" });
      expect(zdaParsed).toMatchObject({ kind: "ZDA", talker });
      expect(rmcParsed && "utcMs" in rmcParsed ? rmcParsed.utcMs : 0).toBe(Date.UTC(2026, 11, 26, 9, 21, 36));
    }
  });

  it("surfaces a void RMC fix so calibration can revoke hasFix", () => {
    expect(parseNmeaSentence(rmc("GP", "092136.00", "261226", "V"))).toMatchObject({
      kind: "RMC",
      status: "V",
    });
  });

  it("parses GGA fix quality", () => {
    expect(parseNmeaSentence(gga("GN", "092136.00", 0))).toMatchObject({ kind: "GGA", hasFix: false, fixQuality: 0 });
    expect(parseNmeaSentence(gga("GN", "092136.00", 1))).toMatchObject({ kind: "GGA", hasFix: true, fixQuality: 1 });
  });
});

describe("GPS sample summary", () => {
  const base = Date.UTC(2026, 11, 26, 9, 21, 36);

  it("computes a rounded median offset and GPS uncertainty", () => {
    const kept: GpsSample[] = [0, 1, 2, 3, 4].map((index) => ({
      utcMs: base + index * 1000,
      utcSecond: Math.floor(base / 1000) + index,
      localNowMs: base + index * 1000 + 40,
      sentence: "RMC",
    }));
    const result = summariseGpsSamples(kept);
    expect(result).toEqual({
      offsetMs: -40,
      uncertaintyMs: 120,
      sampleCount: 5,
      source: "USB GPS (NMEA)",
    });
  });

  it("keeps the earliest arrival when RMC and ZDA share a UTC second", () => {
    const result = summariseGpsSamples([
      { utcMs: base, utcSecond: Math.floor(base / 1000), localNowMs: base + 20, sentence: "RMC" },
      { utcMs: base, utcSecond: Math.floor(base / 1000), localNowMs: base + 90, sentence: "ZDA" },
      { utcMs: base + 1000, utcSecond: Math.floor(base / 1000) + 1, localNowMs: base + 1020, sentence: "RMC" },
      { utcMs: base + 2000, utcSecond: Math.floor(base / 1000) + 2, localNowMs: base + 2020, sentence: "ZDA" },
    ]);
    expect(result.sampleCount).toBe(3);
    expect(result.offsetMs).toBe(-20);
  });

  it("rejects backward or stalled GPS timestamps and backward local clocks", () => {
    expect(() => summariseGpsSamples([
      { utcMs: base, utcSecond: 10, localNowMs: base, sentence: "RMC" },
      { utcMs: base + 1000, utcSecond: 11, localNowMs: base + 1000, sentence: "RMC" },
      { utcMs: base, utcSecond: 9, localNowMs: base + 2000, sentence: "RMC" },
      { utcMs: base + 2000, utcSecond: 12, localNowMs: base + 3000, sentence: "RMC" },
    ])).toThrow("backward or stalled GPS timestamps");

    expect(() => summariseGpsSamples([
      { utcMs: base, utcSecond: 10, localNowMs: base + 10, sentence: "RMC" },
      { utcMs: base + 1000, utcSecond: 11, localNowMs: base + 1010, sentence: "RMC" },
      { utcMs: base + 2000, utcSecond: 12, localNowMs: base + 900, sentence: "RMC" },
    ])).toThrow("backward local clock");

    expect(() => summariseGpsSamples([
      { utcMs: base, utcSecond: 10, localNowMs: base + 10, sentence: "RMC" },
      { utcMs: base + 1000, utcSecond: 11, localNowMs: base + 1010, sentence: "RMC" },
    ])).toThrow("at least three monotonic UTC seconds");
  });

  it("rejects samples whose dispersion or spread exceeds 250 ms", () => {
    expect(() => summariseGpsSamples([
      { utcMs: base, utcSecond: 10, localNowMs: base, sentence: "RMC" },
      { utcMs: base + 1000, utcSecond: 11, localNowMs: base + 1000, sentence: "RMC" },
      { utcMs: base + 2000, utcSecond: 12, localNowMs: base + 2000 - 600, sentence: "RMC" },
    ])).toThrow("inconsistent");
  });
});

describe("USB GPS calibration stream", () => {
  it("reads chunk-split CRLF and LF sentences without calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const lines = [0, 1, 2, 3, 4].map((index) => rmc("GN", utcClock(index), "261226"));
    const payload = `${lines[0]}\r\n${lines[1]}\n${lines[2]}\r\n${lines[3]}\n${lines[4]}\r\n`;
    const bytes = new TextEncoder().encode(payload);
    const mock = createMockSerial({
      chunks: [bytes.slice(0, 7), bytes.slice(7, 21), bytes.slice(21)],
    });
    const start = Date.UTC(2026, 11, 26, 9, 21, 36, 50);
    const result = await calibrateClockFromGps({
      serial: mock.serial,
      now: advancingNow(start, 1000),
      baudRate: 38400,
    });
    expect(result.source).toBe("USB GPS (NMEA)");
    expect(result.sampleCount).toBe(5);
    expect(mock.stats.baudRate).toBe(38400);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mock.stats.close).toBeGreaterThan(0);
  });

  it("does not close a normally selected port before open()", async () => {
    const lines = [0, 1, 2, 3, 4].map((index) => rmc("GP", utcClock(index), "261226"));
    let closeAtOpen = -1;
    const mock = createMockSerial({
      chunks: [encodeLines(lines)],
      onOpen: () => {
        closeAtOpen = mock.stats.close;
      },
    });
    await calibrateClockFromGps({
      serial: mock.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
    });
    expect(closeAtOpen).toBe(0);
    expect(mock.stats.open).toBe(1);
    expect(mock.stats.close).toBeGreaterThan(0);
  });

  it("closes a port that resolves after cancellation", async () => {
    const mock = createMockSerial({ requestDelayMs: 40, hang: true });
    const controller = new AbortController();
    const pending = calibrateClockFromGps({
      serial: mock.serial,
      signal: controller.signal,
      timeoutMs: 1000,
    });
    controller.abort();
    await expect(pending).rejects.toThrow("cancelled");
    await vi.waitFor(() => mock.stats.close >= 1);
    expect(mock.stats.open).toBe(0);
    expect(calibrationInFlight()).toBe(false);
  });

  it("opens the serial port at 4800 baud for GlobalSat BU-353N5 defaults", async () => {
    expect(GPS_BAUD_RATES).toEqual([4800, 9600, 38400, 115200]);
    expect(isGpsBaudRate(4800)).toBe(true);
    expect(isGpsBaudRate(2400)).toBe(false);
    const lines = [0, 1, 2, 3, 4].map((index) => rmc("GP", utcClock(index), "261226"));
    const mock = createMockSerial({ chunks: [encodeLines(lines)] });
    const result = await calibrateClockFromGps({
      serial: mock.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
      baudRate: 4800,
    });
    expect(result.sampleCount).toBe(5);
    expect(mock.stats.baudRate).toBe(4800);
    expect(mock.stats.open).toBe(1);
  });

  it("rejects unsupported USB GPS baud rates before opening a port", async () => {
    const mock = createMockSerial({ chunks: [] });
    await expect(calibrateClockFromGps({
      serial: mock.serial,
      baudRate: 2400 as 4800,
    })).rejects.toThrow("4800, 9600, 38400, or 115200");
    expect(mock.stats.open).toBe(0);
  });

  it("collects multi-constellation RMC samples", async () => {
    const talkers = ["GP", "GN", "GL", "GA", "GB"];
    const mock = createMockSerial({
      chunks: [encodeLines(talkers.map((talker, index) => rmc(talker, utcClock(index), "261226")))],
    });
    const result = await calibrateClockFromGps({
      serial: mock.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
    });
    expect(result.sampleCount).toBe(5);
    expect(result.source).toBe("USB GPS (NMEA)");
  });

  it("rejects a stream of void RMC sentences", async () => {
    const mock = createMockSerial({
      chunks: [encodeLines([0, 1, 2, 3, 4].map((index) => rmc("GP", utcClock(index), "261226", "V")))],
    });
    await expect(calibrateClockFromGps({
      serial: mock.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
      timeoutMs: 40,
    })).rejects.toThrow("stream ended");
  });

  it("rejects cold-start ZDA until RMC A or GGA fix quality confirms a fix", async () => {
    const cold = createMockSerial({
      chunks: [encodeLines([0, 1, 2, 3, 4].map((index) => zda("GP", utcClock(index), "26", "12", "2026")))],
    });
    await expect(calibrateClockFromGps({
      serial: cold.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
      timeoutMs: 40,
    })).rejects.toThrow("stream ended");

    const afterRmc = createMockSerial({
      chunks: [encodeLines([
        rmc("BD", "092136.00", "261226"),
        zda("BD", "092137.00", "26", "12", "2026"),
        zda("BD", "092138.00", "26", "12", "2026"),
        zda("BD", "092139.00", "26", "12", "2026"),
        zda("BD", "092140.00", "26", "12", "2026"),
      ])],
    });
    const rmcResult = await calibrateClockFromGps({
      serial: afterRmc.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
    });
    expect(rmcResult.sampleCount).toBe(5);

    const afterGga = createMockSerial({
      chunks: [encodeLines([
        gga("GA", "092136.00", 1),
        zda("GA", "092136.00", "26", "12", "2026"),
        zda("GA", "092137.00", "26", "12", "2026"),
        zda("GA", "092138.00", "26", "12", "2026"),
      ])],
    });
    const ggaResult = await calibrateClockFromGps({
      serial: afterGga.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
    });
    expect(ggaResult.sampleCount).toBe(3);
  });

  it("deduplicates the same UTC second and keeps the earliest arrival", async () => {
    const mock = createMockSerial({
      chunks: [encodeLines([
        rmc("GP", "092136.00", "261226"),
        zda("GP", "092136.00", "26", "12", "2026"),
        rmc("GP", "092137.00", "261226"),
        zda("GP", "092137.00", "26", "12", "2026"),
        rmc("GP", "092138.00", "261226"),
      ])],
    });
    const arrivals = [
      Date.UTC(2026, 11, 26, 9, 21, 36, 25),
      Date.UTC(2026, 11, 26, 9, 21, 36, 90),
      Date.UTC(2026, 11, 26, 9, 21, 37, 25),
      Date.UTC(2026, 11, 26, 9, 21, 37, 90),
      Date.UTC(2026, 11, 26, 9, 21, 38, 25),
    ];
    let calls = 0;
    const result = await calibrateClockFromGps({
      serial: mock.serial,
      now: () => arrivals[calls++] ?? arrivals[arrivals.length - 1]!,
    });
    expect(result.sampleCount).toBe(3);
    const latencyMs = nmeaTransmissionMs(rmc("GP", "092136.00", "261226"), 9600);
    expect(result.offsetMs).toBe(Math.round(-25 + latencyMs));
  });

  it("compensates NMEA 8N1 transmission latency and scales uncertainty by baud", async () => {
    const line = rmc("GP", "092136.00", "261226");
    expect(nmeaLineByteLength(line)).toBe(new TextEncoder().encode(line).length + 2);
    const bytes = nmeaLineByteLength(line);
    for (const baud of GPS_BAUD_RATES) {
      expect(nmeaTransmissionMs(line, baud)).toBeCloseTo((bytes * 10 * 1000) / baud, 8);
    }
    expect(nmeaTransmissionMs(line, 4800)).toBeGreaterThan(120);
    expect(nmeaLatencyUncertaintyMs(4800, line)).toBeGreaterThan(120);
    expect(nmeaLatencyUncertaintyMs(9600, line)).toBe(120);
    expect(nmeaLatencyUncertaintyMs(38400, line)).toBe(120);
    expect(nmeaLatencyUncertaintyMs(115200, line)).toBe(120);

    const start = Date.UTC(2026, 11, 26, 9, 21, 36, 50);
    const lines = [0, 1, 2, 3, 4].map((index) => rmc("GP", utcClock(index), "261226"));
    const results = [];
    for (const baud of GPS_BAUD_RATES) {
      const mock = createMockSerial({ chunks: [encodeLines(lines)] });
      const result = await calibrateClockFromGps({
        serial: mock.serial,
        now: advancingNow(start, 1000),
        baudRate: baud,
      });
      results.push({ baud, result, latencyMs: nmeaTransmissionMs(lines[0]!, baud) });
    }
    const uncompensated = -50;
    const maxLatency = (baud: number) => Math.max(...lines.map((line) => nmeaTransmissionMs(line, baud)));
    for (const item of results) {
      expect(item.result.offsetMs).toBe(Math.round(uncompensated + item.latencyMs));
      expect(item.result.uncertaintyMs).toBeGreaterThanOrEqual(Math.ceil(Math.max(120, maxLatency(item.baud))));
      expect(item.result.uncertaintyMs).toBeLessThanOrEqual(Math.ceil(Math.max(120, maxLatency(item.baud))) + 2);
    }
    expect(results[0]!.result.offsetMs).toBeGreaterThan(results[1]!.result.offsetMs);
    expect(results[0]!.result.uncertaintyMs).toBeGreaterThan(results[1]!.result.uncertaintyMs);
  });

  it("times out when a fix never arrives", async () => {
    const mock = createMockSerial({ hang: true });
    await expect(calibrateClockFromGps({
      serial: mock.serial,
      timeoutMs: 40,
    })).rejects.toThrow("timed out");
    expect(GPS_FIX_TIMEOUT_MS).toBe(20_000);
    expect(mock.stats.cancel).toBeGreaterThan(0);
    expect(mock.stats.releaseLock).toBeGreaterThan(0);
    expect(mock.stats.close).toBeGreaterThan(0);
    expect(calibrationInFlight()).toBe(false);
  });

  it("cancels when the AbortSignal aborts", async () => {
    const mock = createMockSerial({ hang: true });
    const controller = new AbortController();
    const pending = calibrateClockFromGps({ serial: mock.serial, signal: controller.signal, timeoutMs: 1000 });
    controller.abort();
    await expect(pending).rejects.toThrow("cancelled");
    expect(mock.stats.close).toBeGreaterThan(0);
    expect(calibrationInFlight()).toBe(false);
  });

  it("quietly surfaces serial picker cancellation", async () => {
    const error = new Error("No port selected");
    error.name = "NotFoundError";
    const mock = createMockSerial({ requestError: error });
    await expect(calibrateClockFromGps({ serial: mock.serial })).rejects.toMatchObject({ name: "NotFoundError" });
    expect(isSerialPickerCancelled(error)).toBe(true);
    expect(mock.stats.open).toBe(0);
    expect(calibrationInFlight()).toBe(false);
  });

  it("cleans up the reader and port after a mid-stream disconnect", async () => {
    const mock = createMockSerial({
      chunks: [encodeLines([rmc("GP", "092136.00", "261226")])],
      errorAfterChunks: true,
    });
    await expect(calibrateClockFromGps({
      serial: mock.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
    })).rejects.toThrow();
    expect(mock.stats.cancel).toBeGreaterThan(0);
    expect(mock.stats.releaseLock).toBeGreaterThan(0);
    expect(mock.stats.close).toBeGreaterThan(0);
    expect(calibrationInFlight()).toBe(false);
  });

  it("prevents HTTP and GPS calibration from racing", async () => {
    let release: (() => void) | undefined;
    let blocked = true;
    const fetchMock = vi.fn(async () => {
      if (blocked) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        blocked = false;
      }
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
    const http = calibrateClock({
      fetch: fetchMock as unknown as typeof fetch,
      online: () => true,
      origin: "https://resyn.ch",
      now: () => Date.UTC(2026, 11, 26, 9, 21, 36, 200),
      monotonic: (() => {
        let tick = 0;
        return () => {
          tick += 8;
          return tick;
        };
      })(),
    });
    await vi.waitFor(() => release !== undefined);
    const gps = createMockSerial({ hang: true });
    await expect(calibrateClockFromGps({ serial: gps.serial, timeoutMs: 40 })).rejects.toThrow("already running");
    expect(gps.stats.open).toBe(0);
    release?.();
    await http;
    expect(calibrationInFlight()).toBe(false);

    const hanging = createMockSerial({ hang: true });
    const gpsRun = calibrateClockFromGps({ serial: hanging.serial, timeoutMs: 80 });
    await vi.waitFor(() => calibrationInFlight());
    await expect(calibrateClock({
      fetch: vi.fn() as unknown as typeof fetch,
      online: () => true,
    })).rejects.toThrow("already running");
    await expect(gpsRun).rejects.toThrow("timed out");
    expect(PRIMARY_TIME_URL).toContain("timeapi.io");
  });

  it("reports Web Serial support from navigator", () => {
    const serial = typeof navigator === "undefined"
      ? undefined
      : (navigator as Navigator & { serial?: { requestPort?: unknown } }).serial;
    expect(isWebSerialSupported()).toBe(typeof serial?.requestPort === "function");
  });
});

describe("review regressions", () => {
  it("H1 accepts GNSS GGA qualities 1-5 and revokes fix on quality 0 or RMC V", async () => {
    expect(parseNmeaSentence(gga("GP", "092136.00", 5))).toMatchObject({ hasFix: true, fixQuality: 5 });
    expect(parseNmeaSentence(gga("GP", "092136.00", 6))).toMatchObject({ hasFix: false, fixQuality: 6 });
    expect(parseNmeaSentence(gga("GP", "092136.00", 7))).toMatchObject({ hasFix: false, fixQuality: 7 });
    expect(parseNmeaSentence(gga("GP", "092136.00", 8))).toMatchObject({ hasFix: false, fixQuality: 8 });
    expect(parseNmeaSentence(gga("GP", "092136.00", "1.5"))).toBeNull();
    expect(parseNmeaSentence(gga("GP", "092136.00", "A"))).toBeNull();

    const revokedByGga = createMockSerial({
      chunks: [encodeLines([
        gga("GP", "092136.00", 1),
        gga("GP", "092136.00", 0),
        zda("GP", "092136.00", "26", "12", "2026"),
        zda("GP", "092137.00", "26", "12", "2026"),
        zda("GP", "092138.00", "26", "12", "2026"),
      ])],
    });
    await expect(calibrateClockFromGps({
      serial: revokedByGga.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
    })).rejects.toThrow("stream ended");

    const revokedByRmc = createMockSerial({
      chunks: [encodeLines([
        rmc("GP", "092136.00", "261226"),
        rmc("GP", "092137.00", "261226", "V"),
        zda("GP", "092138.00", "26", "12", "2026"),
        zda("GP", "092139.00", "26", "12", "2026"),
        zda("GP", "092140.00", "26", "12", "2026"),
      ])],
    });
    await expect(calibrateClockFromGps({
      serial: revokedByRmc.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
    })).rejects.toThrow("stream ended");
  });

  it("H2 races a hanging port.open against timeout and abort, then closes a late open", async () => {
    const timed = createMockSerial({ hangOpen: true, hang: true });
    await expect(calibrateClockFromGps({
      serial: timed.serial,
      timeoutMs: 40,
    })).rejects.toThrow("timed out");
    expect(calibrationInFlight()).toBe(false);
    timed.finishOpen();
    await vi.waitFor(() => timed.stats.close >= 2);

    const cancelled = createMockSerial({ hangOpen: true, hang: true });
    const controller = new AbortController();
    const pending = calibrateClockFromGps({
      serial: cancelled.serial,
      signal: controller.signal,
      timeoutMs: 1000,
    });
    await vi.waitFor(() => cancelled.stats.open === 1);
    controller.abort();
    await expect(pending).rejects.toThrow("cancelled");
    expect(calibrationInFlight()).toBe(false);
    cancelled.finishOpen();
    await vi.waitFor(() => cancelled.stats.close >= 2);
  });

  it("H3 caps an unbounded serial buffer and keeps a trailing sentence start", async () => {
    expect(capSerialBuffer("x".repeat(GPS_SERIAL_BUFFER_CAP + 10))).toBe("");
    expect(capSerialBuffer(`${"n".repeat(GPS_SERIAL_BUFFER_CAP)}${rmc("GP", "092136.00", "261226")}`)).toBe(
      rmc("GP", "092136.00", "261226"),
    );
    expect(capSerialBuffer(`$${ "a".repeat(GPS_SERIAL_BUFFER_CAP)}`)).toBe("");

    const noise = new TextEncoder().encode("U".repeat(GPS_SERIAL_BUFFER_CAP + 50));
    const lines = [0, 1, 2, 3, 4].map((index) => rmc("GP", utcClock(index), "261226"));
    const mock = createMockSerial({
      chunks: [noise, encodeLines(lines)],
    });
    const result = await calibrateClockFromGps({
      serial: mock.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
    });
    expect(result.sampleCount).toBe(5);
  });

  it("M1 rejects hex dates, impossible calendar days, and leap seconds", () => {
    expect(parseNmeaSentence(zda("GP", "092136.00", "0x1a", "12", "2026"))).toBeNull();
    expect(parseNmeaSentence(zda("GP", "092136.00", "31", "02", "2026"))).toBeNull();
    expect(parseNmeaSentence(zda("GP", "092136.00", "29", "02", "2025"))).toBeNull();
    expect(parseNmeaSentence(zda("GP", "092136.00", "29", "02", "2024"))).toMatchObject({ kind: "ZDA" });
    expect(parseNmeaSentence(rmc("GP", "092136.00", "310226"))).toBeNull();
    expect(parseNmeaSentence(rmc("GP", "235960.00", "261226"))).toBeNull();
    expect(parseNmeaSentence(zda("GP", "235960.00", "26", "12", "2026"))).toBeNull();
  });

  it("M2 rejects GPS week-rollover and implausible years", () => {
    expect(parseNmeaSentence(rmc("GP", "092136.00", "060180"))).toBeNull();
    expect(parseNmeaSentence(rmc("GP", "092136.00", "261219"))).toBeNull();
    expect(parseNmeaSentence(zda("GP", "092136.00", "26", "12", "1980"))).toBeNull();
    expect(parseNmeaSentence(zda("GP", "092136.00", "26", "12", "1000"))).toBeNull();
    expect(parseNmeaSentence(zda("GP", "092136.00", "26", "12", "2100"))).toBeNull();
    expect(parseNmeaSentence(zda("GP", "092136.00", "26", "12", "2020"))).toMatchObject({ kind: "ZDA" });
  });

  it("M3 starts the fix timeout only after the serial picker returns a port", async () => {
    const lines = [0, 1, 2, 3, 4].map((index) => rmc("GP", utcClock(index), "261226"));
    const mock = createMockSerial({
      requestDelayMs: 80,
      chunks: [encodeLines(lines)],
    });
    const result = await calibrateClockFromGps({
      serial: mock.serial,
      timeoutMs: 40,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
    });
    expect(result.sampleCount).toBe(5);
    expect(mock.stats.open).toBe(1);
  });

  it("L1 accepts NMEA 4.11 timestamps with more than three fractional digits", () => {
    const parsed = parseNmeaSentence(rmc("GP", "092136.0000", "261226"));
    expect(parsed).toMatchObject({ kind: "RMC", status: "A" });
    expect(parsed && "utcMs" in parsed ? parsed.utcMs : 0).toBe(Date.UTC(2026, 11, 26, 9, 21, 36, 0));
    const millis = parseNmeaSentence(zda("GP", "092136.1239", "26", "12", "2026"));
    expect(millis && "utcMs" in millis ? millis.utcMs : 0).toBe(Date.UTC(2026, 11, 26, 9, 21, 36, 123));
  });

  it("L2 requires navigator.serial.requestPort to be a function", () => {
    const original = Object.getOwnPropertyDescriptor(navigator, "serial");
    Object.defineProperty(navigator, "serial", { configurable: true, value: {} });
    expect(isWebSerialSupported()).toBe(false);
    Object.defineProperty(navigator, "serial", {
      configurable: true,
      value: { requestPort: async () => undefined },
    });
    expect(isWebSerialSupported()).toBe(true);
    if (original) Object.defineProperty(navigator, "serial", original);
    else Reflect.deleteProperty(navigator, "serial");
  });

  it("L3 keeps the first sample for a UTC second and rejects a backward GPS timestamp", async () => {
    const base = Date.UTC(2026, 11, 26, 9, 21, 36);
    const result = summariseGpsSamples([
      { utcMs: base, utcSecond: Math.floor(base / 1000), localNowMs: base + 20, sentence: "RMC" },
      { utcMs: base, utcSecond: Math.floor(base / 1000), localNowMs: base + 80, sentence: "ZDA" },
      { utcMs: base + 1000, utcSecond: Math.floor(base / 1000) + 1, localNowMs: base + 1020, sentence: "RMC" },
      { utcMs: base + 2000, utcSecond: Math.floor(base / 1000) + 2, localNowMs: base + 2020, sentence: "RMC" },
    ]);
    expect(result.offsetMs).toBe(-20);

    const mock = createMockSerial({
      chunks: [encodeLines([
        rmc("GP", "092138.00", "261226"),
        rmc("GP", "092137.00", "261226"),
        rmc("GP", "092139.00", "261226"),
      ])],
    });
    await expect(calibrateClockFromGps({
      serial: mock.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 38, 40)),
    })).rejects.toThrow("backward or stalled GPS timestamps");
  });

  it("L4 reports a stream-ended error when USB GPS disconnects before three samples", async () => {
    const mock = createMockSerial({
      chunks: [encodeLines([rmc("GP", "092136.00", "261226")])],
    });
    await expect(calibrateClockFromGps({
      serial: mock.serial,
      now: advancingNow(Date.UTC(2026, 11, 26, 9, 21, 36, 40)),
    })).rejects.toThrow("stream ended");
    expect(calibrationInFlight()).toBe(false);
  });
});
