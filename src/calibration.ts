export const CALIBRATION_SAMPLES = 5;
export const CALIBRATION_TIMEOUT_MS = 4000;
export const DATE_QUANTISATION_MS = 500;

export const PRIMARY_TIME_URL = "https://timeapi.io/api/Time/current/zone?timeZone=UTC";
export const SECONDARY_TIME_URL = "https://time.akamai.com/?iso&ms";

export interface CalibrationSample {
  rtt: number;
  offsetMs: number;
  quantisationMs: number;
  source: string;
}

export interface CalibrationResult {
  offsetMs: number;
  uncertaintyMs: number;
  sampleCount: number;
  source: string;
}

export interface CalibrationDeps {
  fetch?: typeof fetch;
  now?: () => number;
  monotonic?: () => number;
  online?: () => boolean;
  origin?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

let inflight: Promise<CalibrationResult> | null = null;
let inflightKind: "http" | "gps" | null = null;

export function calibrationInFlight(): boolean {
  return inflight !== null;
}

export function claimCalibration(
  kind: "http" | "gps",
  run: () => Promise<CalibrationResult>,
): Promise<CalibrationResult> {
  if (inflight) {
    if (kind === "http" && inflightKind === "http") return inflight;
    return Promise.reject(new Error("Clock calibration is already running. The device clock was left unchanged."));
  }
  inflightKind = kind;
  inflight = run().finally(() => {
    inflight = null;
    inflightKind = null;
  });
  return inflight;
}

export function midpointOffset(serverEpochMs: number, t0: number, t1: number, localNowMs: number): { rtt: number; offsetMs: number; localMidpointMs: number } {
  const rtt = t1 - t0;
  const localMidpointMs = localNowMs - rtt / 2;
  return { rtt, offsetMs: serverEpochMs - localMidpointMs, localMidpointMs };
}

export function median(values: number[]): number {
  if (values.length === 0) throw new Error("Cannot take the median of an empty sample set.");
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

export function rejectOutliers(samples: CalibrationSample[]): CalibrationSample[] {
  if (samples.length === 0) return [];
  const minRtt = Math.min(...samples.map((sample) => sample.rtt));
  const kept = samples.filter((sample) => sample.rtt <= minRtt * 2);
  return [...kept].sort((a, b) => a.rtt - b.rtt).slice(0, 3);
}

export function summariseSamples(samples: CalibrationSample[]): CalibrationResult {
  const kept = rejectOutliers(samples);
  if (kept.length < 3) throw new Error("Clock calibration needs at least three successful samples.");
  const offsetMs = Math.round(median(kept.map((sample) => sample.offsetMs)));
  const offsets = kept.map((sample) => sample.offsetMs);
  const dispersionMs = Math.max(...offsets.map((offset) => Math.abs(offset - offsetMs)));
  const spreadMs = (Math.max(...offsets) - Math.min(...offsets)) / 2;
  const rttMs = median(kept.map((sample) => sample.rtt));
  const maxRtt = Math.max(...kept.map((sample) => sample.rtt));
  const quantisationMs = Math.max(...kept.map((sample) => sample.quantisationMs));
  if (Math.max(dispersionMs, spreadMs) > Math.max(250, maxRtt + quantisationMs)) {
    throw new Error("Clock calibration samples were inconsistent.");
  }
  return {
    offsetMs,
    uncertaintyMs: Math.ceil(rttMs / 2 + quantisationMs + dispersionMs),
    sampleCount: kept.length,
    source: kept[0]!.source,
  };
}

export function formatCalibration(offsetMs: number, uncertaintyMs: number): string {
  if (offsetMs === 0 && uncertaintyMs === 0) return "Device clock";
  const sign = offsetMs > 0 ? "+" : offsetMs < 0 ? "−" : "";
  return `Calibrated: ${sign}${Math.abs(offsetMs)} ms (±${uncertaintyMs} ms)`;
}

export async function calibrateClock(deps: CalibrationDeps = {}): Promise<CalibrationResult> {
  return claimCalibration("http", () => runCalibration(deps));
}

async function runCalibration(deps: CalibrationDeps): Promise<CalibrationResult> {
  throwIfAborted(deps.signal);
  const online = deps.online ?? (() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  if (!online()) throw new Error("Clock calibration needs a network connection. The device clock was left unchanged.");

  const sources: Array<() => Promise<CalibrationSample>> = [
    () => sampleJsonTime(PRIMARY_TIME_URL, "timeapi.io", parseTimeApi, deps),
    () => sampleTextTime(SECONDARY_TIME_URL, "Akamai", parseAkamai, deps),
    () => sampleHeadDate(deps),
  ];

  let lastError: unknown = null;
  for (const sample of sources) {
    throwIfAborted(deps.signal);
    const samples: CalibrationSample[] = [];
    for (let index = 0; index < CALIBRATION_SAMPLES; index += 1) {
      throwIfAborted(deps.signal);
      try {
        samples.push(await sample());
      } catch (error) {
        if (deps.signal?.aborted || isAbortError(error)) throw calibrationAbortError();
        lastError = error;
      }
    }
    throwIfAborted(deps.signal);
    if (samples.length >= 3) {
      try {
        return summariseSamples(samples);
      } catch (error) {
        lastError = error;
      }
    } else if (samples.length > 0) {
      lastError = new Error("Clock calibration needs at least three successful samples.");
    }
  }

  throwIfAborted(deps.signal);
  const detail = lastError instanceof Error ? lastError.message : "The time servers did not respond.";
  throw new Error(`Clock calibration failed. ${detail} The device clock was left unchanged.`);
}

async function sampleJsonTime(
  url: string,
  source: string,
  parse: (payload: unknown) => number,
  deps: CalibrationDeps,
): Promise<CalibrationSample> {
  const { value, t0, t1, localNowMs } = await timedFetch(url, { cache: "no-store" }, deps, async (response) => {
    if (!response.ok) throw new Error(`${source} returned HTTP ${response.status}.`);
    try {
      return await response.json();
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") throw error;
      throw new Error(`${source} returned invalid JSON.`);
    }
  });
  const serverEpochMs = parse(value);
  const measured = midpointOffset(serverEpochMs, t0, t1, localNowMs);
  return { rtt: measured.rtt, offsetMs: measured.offsetMs, quantisationMs: 0, source };
}

async function sampleTextTime(
  url: string,
  source: string,
  parse: (body: string) => number,
  deps: CalibrationDeps,
): Promise<CalibrationSample> {
  const { value, t0, t1, localNowMs } = await timedFetch(url, { cache: "no-store" }, deps, async (response) => {
    if (!response.ok) throw new Error(`${source} returned HTTP ${response.status}.`);
    return response.text();
  });
  const serverEpochMs = parse(value);
  const measured = midpointOffset(serverEpochMs, t0, t1, localNowMs);
  return { rtt: measured.rtt, offsetMs: measured.offsetMs, quantisationMs: 0, source };
}

async function sampleHeadDate(deps: CalibrationDeps): Promise<CalibrationSample> {
  const origin = deps.origin ?? (typeof location === "undefined" ? "" : location.origin);
  if (!origin) throw new Error("Same-origin Date fallback is unavailable.");
  const { value: response, t0, t1, localNowMs } = await timedFetch(`${origin}/`, { method: "HEAD", cache: "no-store" }, deps, async (head) => head);
  const header = response.headers.get("date");
  if (!header) throw new Error("Same-origin response did not include a Date header.");
  const serverEpochMs = Date.parse(header);
  if (!Number.isFinite(serverEpochMs)) throw new Error("Same-origin Date header was invalid.");
  const measured = midpointOffset(serverEpochMs, t0, t1, localNowMs);
  return { rtt: measured.rtt, offsetMs: measured.offsetMs, quantisationMs: DATE_QUANTISATION_MS, source: "HTTP Date" };
}

async function timedFetch<T>(
  url: string,
  init: RequestInit,
  deps: CalibrationDeps,
  read: (response: Response) => Promise<T>,
): Promise<{ value: T; t0: number; t1: number; localNowMs: number }> {
  const fetchImpl = deps.fetch ?? fetch;
  const monotonic = deps.monotonic ?? (() => performance.now());
  const now = deps.now ?? (() => Date.now());
  throwIfAborted(deps.signal);
  const controller = new AbortController();
  const onUserAbort = () => controller.abort();
  if (deps.signal) {
    if (deps.signal.aborted) controller.abort();
    else deps.signal.addEventListener("abort", onUserAbort);
  }
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? CALIBRATION_TIMEOUT_MS);
  const t0 = monotonic();
  try {
    const response = await fetchImpl(url, { ...init, signal: controller.signal });
    const t1 = monotonic();
    const localNowMs = now();
    const value = await read(response);
    throwIfAborted(deps.signal);
    return { value, t0, t1, localNowMs };
  } catch (error) {
    if (deps.signal?.aborted) throw calibrationAbortError();
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Clock calibration timed out.");
    }
    throw error instanceof Error ? error : new Error("Clock calibration network error.");
  } finally {
    clearTimeout(timer);
    deps.signal?.removeEventListener("abort", onUserAbort);
  }
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw calibrationAbortError();
}

function calibrationAbortError(): Error {
  const error = new Error("Clock calibration was cancelled. The device clock was left unchanged.");
  error.name = "AbortError";
  return error;
}

function isAbortError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "name" in error && (error as { name: string }).name === "AbortError");
}

function parseTimeApi(payload: unknown): number {
  if (!payload || typeof payload !== "object") throw new Error("timeapi.io returned an unexpected payload.");
  const data = payload as Record<string, unknown>;
  const year = Number(data.year);
  const month = Number(data.month);
  const day = Number(data.day);
  const hour = Number(data.hour);
  const minute = Number(data.minute);
  const seconds = Number(data.seconds);
  const milliSeconds = Number(data.milliSeconds);
  if (![year, month, day, hour, minute, seconds, milliSeconds].every((value) => Number.isFinite(value))) {
    throw new Error("timeapi.io returned an incomplete timestamp.");
  }
  return Date.UTC(year, month - 1, day, hour, minute, seconds, milliSeconds);
}

function parseAkamai(body: string): number {
  const serverEpochMs = Date.parse(body.trim());
  if (!Number.isFinite(serverEpochMs)) throw new Error("Akamai returned an invalid timestamp.");
  return serverEpochMs;
}
