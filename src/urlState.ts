import type { AppConfig, DeviceId, StationId, Waveform } from "./types";
import { STATION_IDS } from "./stations";
import { DEVICES } from "./devices";
import { canonicalWatchId, watchById, WATCHES } from "./watches";
import { clampHarmonic, FALLBACK_SAMPLE_RATE, profileFor, recommend, waveformForHarmonic } from "./recommend";
import { isKnownLocation, locationForZone, zoneOf } from "./locations";

const DEVICES_IDS = new Set(DEVICES.map((device) => device.id));
const WATCH_IDS = new Set(WATCHES.map((watch) => watch.id));
const STATIONS = new Set<string>(STATION_IDS);
const WAVES = new Set(["square", "sawtooth"]);
export const OFFSET_LIMIT_MS = 5000;

export function clampOffsetMs(value: unknown): number | null {
  if (typeof value === "string" && value.trim() === "") return null;
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return null;
  return Math.min(OFFSET_LIMIT_MS, Math.max(-OFFSET_LIMIT_MS, Math.trunc(numeric)));
}

function parseDevice(value: string | null, fallback: DeviceId): DeviceId {
  if (value === "ios" || value === "android") return "phone";
  if (value && DEVICES_IDS.has(value as DeviceId)) return value as DeviceId;
  return fallback;
}

export function isValidTimeZone(loc: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: loc });
    return true;
  } catch {
    return false;
  }
}

function parseLoc(loc: string | null, fallback: string): string {
  if (!loc || loc.length >= 80) return fallback;
  if (isKnownLocation(loc) || isValidTimeZone(loc)) return loc;
  return fallback;
}

function recommendedStation(config: AppConfig, sampleRate: number, date: Date): StationId {
  const place = locationForZone(config.loc);
  return recommend(config.device, zoneOf(config.loc), config.watch, place.name, Boolean(config.boost), sampleRate, date).station;
}

function activeStation(config: AppConfig, sampleRate: number, date: Date): StationId {
  if (config.station && watchById(config.watch).stations.includes(config.station)) return config.station;
  return recommendedStation(config, sampleRate, date);
}

export function parseConfig(search: string, fallback: AppConfig, sampleRate = FALLBACK_SAMPLE_RATE, date = new Date()): AppConfig {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const device = params.get("device");
  const loc = params.get("loc");
  const watch = params.get("watch");
  const boost = params.get("boost");
  const station = params.get("station");
  const harmonic = params.get("harmonic");
  const wave = params.get("wave");
  const gain = params.get("gain");
  const offset = params.get("offset");

  const config: AppConfig = {
    device: parseDevice(device, fallback.device),
    loc: parseLoc(loc, fallback.loc),
    watch: watch && (WATCH_IDS.has(watch) || WATCH_IDS.has(canonicalWatchId(watch))) ? canonicalWatchId(watch) : fallback.watch,
  };
  if (params.has("boost")) {
    if (boost === "1" || boost === "true") config.boost = true;
  } else if (fallback.boost) {
    config.boost = true;
  }

  if (params.has("station")) {
    if (station && STATIONS.has(station) && watchById(config.watch).stations.includes(station as StationId)) {
      config.station = station as StationId;
    }
  } else if (fallback.station && watchById(config.watch).stations.includes(fallback.station)) {
    config.station = fallback.station;
  }
  if (wave && WAVES.has(wave)) config.wave = wave as Waveform;
  if (harmonic && /^\d+$/.test(harmonic)) {
    const value = Number(harmonic);
    if (value >= 2 && value <= 8) {
      config.harmonic = clampHarmonic(activeStation(config, sampleRate, date), value, config.device, sampleRate, config.wave);
    }
  }
  if (gain && /^-?\d+(\.\d+)?$/.test(gain)) {
    const value = Number(gain);
    if (value >= 0.01 && value <= 0.4) config.gain = value;
  }
  if (offset && /^-?\d+$/.test(offset)) {
    const value = clampOffsetMs(offset);
    if (value !== null && value >= -OFFSET_LIMIT_MS && value <= OFFSET_LIMIT_MS && Number(offset) === value) {
      config.offset = value;
    }
  }
  return config;
}

export function baseUrlDefaults(
  config: AppConfig,
  sampleRate = FALLBACK_SAMPLE_RATE,
  date = new Date(),
): { station: StationId; harmonic: number; wave: Waveform; gain: number; offset: number } {
  const station = activeStation(config, sampleRate, date);
  const rec = recommendedStation(config, sampleRate, date);
  const active = profileFor(config.device, station, undefined, sampleRate);
  return {
    station: rec,
    harmonic: active.harmonic,
    wave: active.wave,
    gain: 0.06,
    offset: 0,
  };
}

export function persistedSearch(config: AppConfig, home: AppConfig, sampleRate = FALLBACK_SAMPLE_RATE, date = new Date()): string {
  if (isDefaultHome(config, home)) return "";
  return serializeConfig(config, baseUrlDefaults(config, sampleRate, date), sampleRate, date);
}

export function serializeConfig(
  config: AppConfig,
  defaults: { station: StationId; harmonic: number; wave: Waveform; gain: number; offset: number },
  sampleRate = FALLBACK_SAMPLE_RATE,
  date = new Date(),
): string {
  const params = new URLSearchParams();
  params.set("device", config.device);
  params.set("loc", config.loc);
  params.set("watch", config.watch);
  if (config.boost) params.set("boost", "1");
  if (config.station && config.station !== defaults.station) params.set("station", config.station);
  const harmonic = config.harmonic
    ? clampHarmonic(config.station ?? defaults.station, config.harmonic, config.device, sampleRate, config.wave)
    : undefined;
  if (harmonic && harmonic !== defaults.harmonic) params.set("harmonic", String(harmonic));
  const inferredWave = waveformForHarmonic(harmonic ?? defaults.harmonic);
  if (config.wave && config.wave !== inferredWave) params.set("wave", config.wave);
  if (config.gain !== undefined && Math.abs(config.gain - defaults.gain) > 0.0001) params.set("gain", config.gain.toFixed(3).replace(/0+$/, "").replace(/\.$/, ""));
  if (config.offset) params.set("offset", String(config.offset));
  return `?${params.toString()}`;
}

export function isDefaultHome(config: AppConfig, home: AppConfig): boolean {
  return config.device === home.device
    && config.loc === home.loc
    && config.watch === home.watch
    && !config.boost
    && !config.station
    && !config.harmonic
    && !config.wave
    && config.gain === undefined
    && !config.offset;
}

export function cleanHomeUrl(pathname: string, hash = ""): string {
  return `${pathname}${hash}`;
}

export function writeUrl(
  config: AppConfig,
  defaults: { station: StationId; harmonic: number; wave: Waveform; gain: number; offset: number },
  home: AppConfig,
  sampleRate = FALLBACK_SAMPLE_RATE,
  date = new Date(),
): void {
  const next = isDefaultHome(config, home)
    ? cleanHomeUrl(window.location.pathname, window.location.hash)
    : `${window.location.pathname}${serializeConfig(config, defaults, sampleRate, date)}${window.location.hash}`;
  window.history.replaceState(null, "", next);
}
