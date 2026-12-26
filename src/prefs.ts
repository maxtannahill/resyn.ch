import type { AppConfig, DeviceId, StationId } from "./types";
import { DEVICES } from "./devices";
import { STATION_IDS } from "./stations";
import { isKnownLocation } from "./locations";
import { isValidTimeZone, parseConfig } from "./urlState";
import { canonicalWatchId, watchById, WATCHES } from "./watches";
import { FALLBACK_SAMPLE_RATE } from "./recommend";

export const PREFS_KEY = "resyn.ch:prefs:v1";

const DEVICE_IDS = new Set(DEVICES.map((device) => device.id));
const WATCH_IDS = new Set(WATCHES.map((watch) => watch.id));
const STATIONS = new Set<string>(STATION_IDS);

export interface StoredPrefs {
  watch?: string;
  loc?: string;
  device?: DeviceId;
  boost?: boolean;
  station?: StationId;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function storageOrNull(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function validatePrefs(value: unknown): StoredPrefs | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const prefs: StoredPrefs = {};
  if (typeof raw.watch === "string" && (WATCH_IDS.has(raw.watch) || WATCH_IDS.has(canonicalWatchId(raw.watch)))) {
    prefs.watch = canonicalWatchId(raw.watch);
  }
  if (typeof raw.loc === "string" && raw.loc.length > 0 && raw.loc.length < 80 && (isKnownLocation(raw.loc) || isValidTimeZone(raw.loc))) {
    prefs.loc = raw.loc;
  }
  if (typeof raw.device === "string" && DEVICE_IDS.has(raw.device as DeviceId)) {
    prefs.device = raw.device as DeviceId;
  }
  if (raw.boost === true) prefs.boost = true;
  if (typeof raw.station === "string" && STATIONS.has(raw.station)) {
    prefs.station = raw.station as StationId;
  }
  return prefs;
}

export function readPrefs(storage?: StorageLike | null): StoredPrefs | null {
  const store = storageOrNull(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(PREFS_KEY);
    if (!raw) return null;
    return validatePrefs(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writePrefs(config: AppConfig, storage?: StorageLike | null): void {
  const store = storageOrNull(storage);
  if (!store) return;
  const prefs: StoredPrefs = {
    watch: config.watch,
    loc: config.loc,
    device: config.device,
  };
  if (config.boost) prefs.boost = true;
  if (config.station) prefs.station = config.station;
  try {
    store.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Private browsing or disabled storage must never break the app.
  }
}

export function fallbackFromPrefs(defaults: AppConfig, prefs: StoredPrefs | null): AppConfig {
  if (!prefs) return { ...defaults };
  const next: AppConfig = {
    device: prefs.device ?? defaults.device,
    loc: prefs.loc ?? defaults.loc,
    watch: prefs.watch ?? defaults.watch,
  };
  if (prefs.boost) next.boost = true;
  if (prefs.station && watchById(next.watch).stations.includes(prefs.station)) {
    next.station = prefs.station;
  }
  return next;
}

export function resolveConfig(
  search: string,
  defaults: AppConfig,
  storage?: StorageLike | null,
  sampleRate = FALLBACK_SAMPLE_RATE,
): AppConfig {
  return parseConfig(search, fallbackFromPrefs(defaults, readPrefs(storage)), sampleRate);
}
