import {
  claimCalibration,
  median,
  type CalibrationResult,
} from "./calibration";

export const GPS_BAUD_RATE = 9600;
export const GPS_SAMPLES = 5;
export const GPS_FIX_TIMEOUT_MS = 20_000;
export const NMEA_LATENCY_UNCERTAINTY_MS = 120;
export const NMEA_LINE_ENDING_BYTES = 2;
export const NMEA_BITS_PER_BYTE_8N1 = 10;
export const GPS_SERIAL_BUFFER_CAP = 4096;
export const GPS_BAUD_RATES = [4800, 9600, 38400, 115200] as const;

export type GpsBaudRate = (typeof GPS_BAUD_RATES)[number];

const NMEA_TALKERS = new Set(["GP", "GN", "GL", "GA", "GB", "BD"]);
const GNSS_FIX_QUALITIES = new Set([1, 2, 3, 4, 5]);

export interface GpsSample {
  utcMs: number;
  utcSecond: number;
  localNowMs: number;
  sentence: "RMC" | "ZDA";
  latencyMs?: number;
}

export interface ParsedNmeaRmc {
  kind: "RMC";
  talker: string;
  status: "A" | "V";
  utcMs: number;
  utcSecond: number;
}

export interface ParsedNmeaZda {
  kind: "ZDA";
  talker: string;
  utcMs: number;
  utcSecond: number;
}

export interface ParsedNmeaGga {
  kind: "GGA";
  talker: string;
  fixQuality: number;
  hasFix: boolean;
}

export type ParsedNmeaSentence = ParsedNmeaRmc | ParsedNmeaZda | ParsedNmeaGga;

export interface GpsSerialPort {
  readable: ReadableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
}

export interface GpsSerial {
  requestPort(options?: unknown): Promise<GpsSerialPort>;
}

export interface GpsCalibrationDeps {
  now?: () => number;
  serial?: GpsSerial;
  baudRate?: GpsBaudRate;
  signal?: AbortSignal;
  timeoutMs?: number;
  sampleTarget?: number;
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== "undefined"
    && "serial" in navigator
    && typeof (navigator as Navigator & { serial?: { requestPort?: unknown } }).serial?.requestPort === "function";
}

export function isGpsBaudRate(value: number): value is GpsBaudRate {
  return (GPS_BAUD_RATES as readonly number[]).includes(value);
}

export function isSerialPickerCancelled(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "name" in error && (error as { name: string }).name === "NotFoundError");
}

export function nmeaChecksum(body: string): string {
  let checksum = 0;
  for (let index = 0; index < body.length; index += 1) {
    checksum ^= body.charCodeAt(index);
  }
  return checksum.toString(16).toUpperCase().padStart(2, "0");
}

export function parseNmeaSentence(line: string): ParsedNmeaSentence | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("$")) return null;
  const star = trimmed.lastIndexOf("*");
  if (star < 1 || star + 3 !== trimmed.length) return null;
  const body = trimmed.slice(1, star);
  const given = trimmed.slice(star + 1).toUpperCase();
  if (!/^[0-9A-F]{2}$/.test(given) || nmeaChecksum(body) !== given) return null;

  const fields = body.split(",");
  const identity = fields[0] ?? "";
  if (identity.length < 5) return null;
  const talker = identity.slice(0, 2);
  const type = identity.slice(2);
  if (!NMEA_TALKERS.has(talker)) return null;

  if (type === "RMC") return parseRmc(talker, fields);
  if (type === "ZDA") return parseZda(talker, fields);
  if (type === "GGA") return parseGga(talker, fields);
  return null;
}

export function nmeaLineByteLength(line: string): number {
  return new TextEncoder().encode(line.trim()).length + NMEA_LINE_ENDING_BYTES;
}

export function nmeaTransmissionMs(line: string, baudRate: number): number {
  return (nmeaLineByteLength(line) * NMEA_BITS_PER_BYTE_8N1 * 1000) / baudRate;
}

export function nmeaLatencyUncertaintyMs(baudRate: number, line = ""): number {
  const transmissionMs = line
    ? nmeaTransmissionMs(line, baudRate)
    : (80 * NMEA_BITS_PER_BYTE_8N1 * 1000) / baudRate;
  return Math.max(NMEA_LATENCY_UNCERTAINTY_MS, transmissionMs);
}

export function summariseGpsSamples(samples: GpsSample[], baudRate: GpsBaudRate = GPS_BAUD_RATE): CalibrationResult {
  const kept = dedupeEarliestByUtcSecond(samples);
  if (kept.length < 3) throw new Error("USB GPS calibration needs at least three monotonic UTC seconds.");
  assertMonotonicSamples(kept);
  assertArrivalOrder(samples);

  const offsets = kept.map((sample) => sample.utcMs - sample.localNowMs);
  const offsetMs = Math.round(median(offsets));
  const dispersionMs = Math.max(...offsets.map((offset) => Math.abs(offset - offsetMs)));
  const spreadMs = (Math.max(...offsets) - Math.min(...offsets)) / 2;
  if (Math.max(dispersionMs, spreadMs) > 250) {
    throw new Error("USB GPS calibration samples were inconsistent.");
  }
  const latencyMs = Math.max(...kept.map((sample) => sample.latencyMs ?? nmeaLatencyUncertaintyMs(baudRate)));
  return {
    offsetMs,
    uncertaintyMs: Math.ceil(Math.max(NMEA_LATENCY_UNCERTAINTY_MS, latencyMs) + dispersionMs),
    sampleCount: kept.length,
    source: "USB GPS (NMEA)",
  };
}

export async function calibrateClockFromGps(deps: GpsCalibrationDeps = {}): Promise<CalibrationResult> {
  return claimCalibration("gps", () => runGpsCalibration(deps));
}

async function runGpsCalibration(deps: GpsCalibrationDeps): Promise<CalibrationResult> {
  const now = deps.now ?? (() => Date.now());
  const baudRate = deps.baudRate ?? GPS_BAUD_RATE;
  if (!isGpsBaudRate(baudRate)) {
    throw new Error("USB GPS baud rate must be 4800, 9600, 38400, or 115200.");
  }
  const serial = deps.serial ?? defaultSerial();
  if (!serial) {
    throw new Error("USB GPS calibration needs Web Serial. The device clock was left unchanged.");
  }
  if (deps.signal?.aborted) {
    throw abortError();
  }

  let port: GpsSerialPort | null = null;
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let pendingRead: Promise<ReadableStreamReadResult<Uint8Array>> | null = null;
  let timeout: { promise: Promise<never>; clear: () => void } | null = null;
  const timeoutMs = deps.timeoutMs ?? GPS_FIX_TIMEOUT_MS;
  const sampleTarget = deps.sampleTarget ?? GPS_SAMPLES;
  const samples: GpsSample[] = [];
  const seenSeconds = new Set<number>();
  let hasFix = false;
  let lastUtcSecond: number | null = null;
  let lastLocalNowMs: number | null = null;
  let streamEnded = false;

  const abort = abortPromise(deps.signal);
  abort.promise.catch(() => undefined);

  try {
    const portRequest = serial.requestPort();
    let abandoned = false;
    portRequest.then((latePort) => {
      if (abandoned) void latePort.close().catch(() => undefined);
    }).catch(() => undefined);
    try {
      port = await Promise.race([portRequest, abort.promise]);
    } catch (error) {
      abandoned = true;
      throw error;
    }

    timeout = createTimeout(timeoutMs);
    timeout.promise.catch(() => undefined);

    const opening = port;
    const openPromise = opening.open({ baudRate });
    openPromise.catch(() => undefined);
    try {
      await Promise.race([openPromise, timeout.promise, abort.promise]);
    } catch (error) {
      void openPromise.then(() => {
        void opening.close().catch(() => undefined);
      }).catch(() => undefined);
      throw error;
    }

    if (!port.readable) throw new Error("USB GPS serial port is not readable.");
    reader = port.readable.getReader();

    const decoder = new TextDecoder();
    let buffer = "";

    while (samples.length < sampleTarget) {
      pendingRead = reader.read();
      const chunk = await Promise.race([pendingRead, timeout.promise, abort.promise]);
      pendingRead = null;
      if (chunk.done) {
        streamEnded = true;
        break;
      }
      buffer = capSerialBuffer(buffer + decoder.decode(chunk.value, { stream: true }));
      const extracted = takeCompleteLines(buffer);
      buffer = extracted.rest;
      for (const line of extracted.lines) {
        const receivedAtMs = now();
        const latencyMs = nmeaTransmissionMs(line, baudRate);
        const localNowMs = receivedAtMs - latencyMs;
        const parsed = parseNmeaSentence(line);
        if (!parsed) continue;
        if (parsed.kind === "GGA") {
          hasFix = parsed.hasFix;
          continue;
        }
        if (parsed.kind === "RMC" && parsed.status === "V") {
          hasFix = false;
          continue;
        }
        if (parsed.kind === "RMC") hasFix = true;
        if (parsed.kind === "ZDA" && !hasFix) continue;

        if (seenSeconds.has(parsed.utcSecond)) continue;
        if (lastUtcSecond !== null && parsed.utcSecond < lastUtcSecond) {
          throw new Error("USB GPS calibration rejected backward or stalled GPS timestamps.");
        }
        if (lastLocalNowMs !== null && localNowMs < lastLocalNowMs) {
          throw new Error("USB GPS calibration rejected a backward local clock step.");
        }

        seenSeconds.add(parsed.utcSecond);
        lastUtcSecond = parsed.utcSecond;
        lastLocalNowMs = localNowMs;
        samples.push({
          utcMs: parsed.utcMs,
          utcSecond: parsed.utcSecond,
          localNowMs,
          sentence: parsed.kind,
          latencyMs,
        });
        if (samples.length >= sampleTarget) break;
      }
    }

    if (samples.length < 3) {
      if (streamEnded) {
        throw new Error("USB GPS stream ended before enough valid samples were collected. The device clock was left unchanged.");
      }
      throw new Error("USB GPS calibration timed out waiting for a valid fix. The device clock was left unchanged.");
    }
    return summariseGpsSamples(samples, baudRate);
  } catch (error) {
    if (isSerialPickerCancelled(error)) throw error;
    if (isAbortError(error) || deps.signal?.aborted) {
      throw new Error("USB GPS calibration was cancelled. The device clock was left unchanged.");
    }
    if (isTimeoutError(error)) {
      throw new Error("USB GPS calibration timed out waiting for a valid fix. The device clock was left unchanged.");
    }
    throw error instanceof Error ? error : new Error("USB GPS calibration failed. The device clock was left unchanged.");
  } finally {
    timeout?.clear();
    abort.clear();
    await closeSerialQuietly(reader, port);
    if (pendingRead) await pendingRead.catch(() => undefined);
  }
}

function parseRmc(talker: string, fields: string[]): ParsedNmeaRmc | null {
  const status = fields[2];
  if (status === "V") {
    return { kind: "RMC", talker, status: "V", utcMs: 0, utcSecond: 0 };
  }
  if (status !== "A") return null;
  const utc = parseUtcClock(fields[1] ?? "");
  const date = parseRmcDate(fields[9] ?? "");
  if (!utc || !date) return null;
  const utcMs = utcEpochMs(date.year, date.month, date.day, utc);
  if (utcMs === null) return null;
  return { kind: "RMC", talker, status: "A", utcMs, utcSecond: Math.floor(utcMs / 1000) };
}

function parseZda(talker: string, fields: string[]): ParsedNmeaZda | null {
  const utc = parseUtcClock(fields[1] ?? "");
  const dayField = fields[2] ?? "";
  const monthField = fields[3] ?? "";
  const yearField = fields[4] ?? "";
  if (!utc || !/^\d{2}$/.test(dayField) || !/^\d{2}$/.test(monthField) || !/^\d{4}$/.test(yearField)) return null;
  const day = Number(dayField);
  const month = Number(monthField);
  const year = Number(yearField);
  if (!isPlausibleGpsYear(year)) return null;
  const utcMs = utcEpochMs(year, month, day, utc);
  if (utcMs === null) return null;
  return { kind: "ZDA", talker, utcMs, utcSecond: Math.floor(utcMs / 1000) };
}

function parseGga(talker: string, fields: string[]): ParsedNmeaGga | null {
  const qualityField = fields[6] ?? "";
  if (!/^\d+$/.test(qualityField)) return null;
  const fixQuality = Number(qualityField);
  return { kind: "GGA", talker, fixQuality, hasFix: GNSS_FIX_QUALITIES.has(fixQuality) };
}

function parseUtcClock(value: string): { hour: number; minute: number; second: number; millis: number } | null {
  const match = /^(\d{2})(\d{2})(\d{2})(?:\.(\d+))?$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = Number(match[3]);
  const fraction = match[4] ?? "0";
  const millis = Number(fraction.slice(0, 3).padEnd(3, "0"));
  if (hour > 23 || minute > 59 || second > 59) return null;
  return { hour, minute, second, millis };
}

function parseRmcDate(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{2})(\d{2})(\d{2})$/.exec(value);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const yy = Number(match[3]);
  const year = yy >= 80 ? 1900 + yy : 2000 + yy;
  if (!isPlausibleGpsYear(year)) return null;
  if (utcEpochMs(year, month, day, { hour: 0, minute: 0, second: 0, millis: 0 }) === null) return null;
  return { year, month, day };
}

function isPlausibleGpsYear(year: number): boolean {
  return year >= 2020 && year <= 2099;
}

function utcEpochMs(
  year: number,
  month: number,
  day: number,
  utc: { hour: number; minute: number; second: number; millis: number },
): number | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const utcMs = Date.UTC(year, month - 1, day, utc.hour, utc.minute, utc.second, utc.millis);
  if (!Number.isFinite(utcMs)) return null;
  const roundTrip = new Date(utcMs);
  if (
    roundTrip.getUTCFullYear() !== year
    || roundTrip.getUTCMonth() !== month - 1
    || roundTrip.getUTCDate() !== day
  ) {
    return null;
  }
  return utcMs;
}

function dedupeEarliestByUtcSecond(samples: GpsSample[]): GpsSample[] {
  const kept: GpsSample[] = [];
  const seen = new Set<number>();
  for (const sample of samples) {
    if (seen.has(sample.utcSecond)) continue;
    seen.add(sample.utcSecond);
    kept.push(sample);
  }
  return kept;
}

function assertArrivalOrder(samples: GpsSample[]): void {
  let previousUtc: number | null = null;
  let previousLocal: number | null = null;
  for (const sample of samples) {
    if (previousUtc !== null && sample.utcSecond < previousUtc) {
      throw new Error("USB GPS calibration rejected backward or stalled GPS timestamps.");
    }
    if (previousLocal !== null && sample.localNowMs < previousLocal) {
      throw new Error("USB GPS calibration rejected a backward local clock step.");
    }
    previousUtc = sample.utcSecond;
    previousLocal = sample.localNowMs;
  }
}

function assertMonotonicSamples(samples: GpsSample[]): void {
  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1]!;
    const current = samples[index]!;
    if (current.utcSecond <= previous.utcSecond) {
      throw new Error("USB GPS calibration rejected backward or stalled GPS timestamps.");
    }
    if (current.localNowMs < previous.localNowMs) {
      throw new Error("USB GPS calibration rejected a backward local clock step.");
    }
  }
}

export function capSerialBuffer(buffer: string, cap = GPS_SERIAL_BUFFER_CAP): string {
  if (buffer.length <= cap) return buffer;
  const lastDollar = buffer.lastIndexOf("$");
  if (lastDollar < 0) return "";
  const tail = buffer.slice(lastDollar);
  return tail.length > cap ? "" : tail;
}

function takeCompleteLines(buffer: string): { lines: string[]; rest: string } {
  const lines: string[] = [];
  let rest = buffer;
  while (true) {
    const newline = rest.search(/\r?\n/);
    if (newline < 0) break;
    lines.push(rest.slice(0, newline));
    rest = rest.slice(newline).replace(/^\r?\n/, "");
  }
  return { lines, rest };
}

function defaultSerial(): GpsSerial | null {
  if (!isWebSerialSupported()) return null;
  return (navigator as Navigator & { serial: GpsSerial }).serial;
}

function createTimeout(timeoutMs: number): { promise: Promise<never>; clear: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const promise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error("USB GPS calibration timed out.");
      error.name = "GpsTimeoutError";
      reject(error);
    }, timeoutMs);
  });
  return {
    promise,
    clear: () => {
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}

function abortPromise(signal?: AbortSignal): { promise: Promise<never>; clear: () => void } {
  if (!signal) return { promise: new Promise(() => undefined), clear: () => undefined };
  let onAbort: (() => void) | undefined;
  const promise = new Promise<never>((_, reject) => {
    onAbort = () => reject(abortError());
    if (signal.aborted) onAbort();
    else signal.addEventListener("abort", onAbort, { once: true });
  });
  return {
    promise,
    clear: () => {
      if (onAbort) signal.removeEventListener("abort", onAbort);
    },
  };
}

function abortError(): Error {
  const error = new Error("USB GPS calibration was cancelled.");
  error.name = "AbortError";
  return error;
}

function isAbortError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "name" in error && (error as { name: string }).name === "AbortError");
}

function isTimeoutError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "name" in error && (error as { name: string }).name === "GpsTimeoutError");
}

async function closeSerialQuietly(
  reader: ReadableStreamDefaultReader<Uint8Array> | null,
  port: GpsSerialPort | null,
): Promise<void> {
  if (reader) {
    try {
      await reader.cancel();
    } catch {
      // The stream may already be closed or errored after a disconnect.
    }
    try {
      reader.releaseLock();
    } catch {
      // Releasing a lock after cancel can throw if the reader is already gone.
    }
  }
  if (port) {
    try {
      await port.close();
    } catch {
      // Closing an already-disconnected port should not hide the original error.
    }
  }
}
