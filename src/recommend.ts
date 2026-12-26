import { junghansNeedsLocalAdjust, junghansResidualMinutes } from "./instructions";
import { STATIONS } from "./stations";
import type { AudioProfile, DeviceId, StationGroup, StationId, Waveform } from "./types";
import { homeCity, listenCity, watchById, type CityChoice } from "./watches";
import { locationForZone } from "./locations";

export interface Recommendation {
  station: StationId;
  profile: AudioProfile;
  home: CityChoice;
  listen: CityChoice;
  temporaryCity: boolean;
  boostAvailable: boolean;
  boost: boolean;
  reason: string;
  unsupportedHomeOffset?: CityChoice["unsupportedHomeOffset"];
}

const NYQUIST_GUARD_HZ = 22000;
export const FALLBACK_SAMPLE_RATE = 44100;
const HARD_STATIONS = new Set<StationId>(["bpc", "dcf77"]);
const HARMONIC_CHOICES = [2, 3, 4, 5, 6, 7, 8];

export function usableAudioCeiling(sampleRate = FALLBACK_SAMPLE_RATE): number {
  const rate = sampleRate > 0 ? sampleRate : FALLBACK_SAMPLE_RATE;
  return Math.min(NYQUIST_GUARD_HZ, rate * 0.48);
}

export function waveformForHarmonic(harmonic: number): Waveform {
  return harmonic % 2 === 0 ? "sawtooth" : "square";
}

export function validHarmonics(station: StationId, sampleRate = FALLBACK_SAMPLE_RATE, wave?: Waveform): number[] {
  const carrierHz = STATIONS[station].carrierHz;
  const ceiling = usableAudioCeiling(sampleRate);
  return HARMONIC_CHOICES.filter((harmonic) => {
    if (carrierHz / harmonic > ceiling) return false;
    return wave !== "square" || harmonic % 2 === 1;
  });
}

export function clampHarmonic(
  station: StationId,
  harmonic: number | undefined,
  device: DeviceId,
  sampleRate = FALLBACK_SAMPLE_RATE,
  wave?: Waveform,
): number {
  const valid = validHarmonics(station, sampleRate, wave);
  if (harmonic && valid.includes(harmonic)) return harmonic;
  if (harmonic && valid.length > 0) {
    return valid.reduce((best, candidate) => (
      Math.abs(candidate - harmonic) < Math.abs(best - harmonic) ? candidate : best
    ));
  }
  return bestHarmonic(device, STATIONS[station].carrierHz, sampleRate, wave, station);
}

export function recommend(
  device: DeviceId,
  timeZone: string,
  watchId: string,
  locationName = "",
  boost = false,
  sampleRate = FALLBACK_SAMPLE_RATE,
  date = new Date(),
): Recommendation {
  const watch = watchById(watchId);
  const place = locationForZone(timeZone);
  const zone = place.timeZone;
  const name = locationName || place.name;
  const home = homeCity(watch, zone, name, date);
  const nativeGroup = home.receives && home.group === place.region ? home.group : place.region;
  const native = bestProfile(device, nativeStations(watch.stations, nativeGroup, zone), sampleRate);
  const boostAvailable = HARD_STATIONS.has(native.station) && watch.stations.includes("jjy40");
  const useBoost = boost && boostAvailable;
  const profile = useBoost ? profileFor(device, "jjy40", undefined, sampleRate) : native;
  const listen = listenCity(watch, STATIONS[profile.station].group, zone, name, date);
  const temporaryCity = home.code !== listen.code || !home.receives || Boolean(home.unsupportedHomeOffset);
  return {
    station: profile.station,
    profile,
    home,
    listen,
    temporaryCity,
    boostAvailable,
    boost: useBoost,
    reason: unsupportedOffsetReason(home) ?? junghansReason(watch.family, useBoost, temporaryCity, zone, profile.station, date),
    unsupportedHomeOffset: home.unsupportedHomeOffset,
  };
}

function unsupportedOffsetReason(home: CityChoice): string | null {
  const mismatch = home.unsupportedHomeOffset;
  if (!mismatch) return null;
  const delta = mismatch.deltaMinutes;
  const adjust = delta > 0 ? `add ${delta} minutes` : `subtract ${Math.abs(delta)} minutes`;
  return `This watch has no selectable city for ${formatOffset(mismatch.targetOffsetMinutes)}. Sync on a receiving city, then set ${home.code} and ${adjust} so the hands match local time.`;
}

function formatOffset(minutes: number): string {
  const sign = minutes >= 0 ? "+" : "−";
  const abs = Math.abs(minutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${String(mins).padStart(2, "0")}`;
}

export function resolveRecommendation(
  device: DeviceId,
  timeZone: string,
  watchId: string,
  locationName = "",
  boost = false,
  harmonic?: number,
  station?: StationId,
  sampleRate = FALLBACK_SAMPLE_RATE,
  date = new Date(),
  wave?: Waveform,
): Recommendation {
  const rec = recommend(device, timeZone, watchId, locationName, boost, sampleRate, date);
  const watch = watchById(watchId);
  const chosenStation = station && watch.stations.includes(station) ? station : rec.station;
  const profile = profileFor(device, chosenStation, harmonic, sampleRate, wave);
  if (chosenStation === rec.station) {
    return { ...rec, station: chosenStation, profile };
  }
  const place = locationForZone(timeZone);
  const zone = place.timeZone;
  const name = locationName || place.name;
  const listen = listenCity(watch, STATIONS[chosenStation].group, zone, name, date);
  const temporaryCity = rec.home.code !== listen.code || !rec.home.receives || Boolean(rec.home.unsupportedHomeOffset);
  return {
    station: chosenStation,
    profile,
    home: rec.home,
    listen,
    temporaryCity,
    boostAvailable: rec.boostAvailable,
    boost: false,
    reason: unsupportedOffsetReason(rec.home) ?? junghansReason(watch.family, false, temporaryCity, zone, chosenStation, date),
    unsupportedHomeOffset: rec.home.unsupportedHomeOffset,
  };
}

export function profileFor(
  device: DeviceId,
  station: StationId,
  harmonic?: number,
  sampleRate = FALLBACK_SAMPLE_RATE,
  wave?: Waveform,
): AudioProfile {
  const carrierHz = STATIONS[station].carrierHz;
  const chosen = clampHarmonic(station, harmonic && harmonic >= 2 ? harmonic : undefined, device, sampleRate, wave);
  const baseHz = carrierHz / chosen;
  const audible = baseHz < 17500;
  return {
    station,
    harmonic: chosen,
    baseHz,
    carrierHz,
    audible,
    toneLabel: audible ? `${formatHz(baseHz)} audible tone` : `${formatHz(baseHz)} near-silent tone`,
    wave: wave ?? waveformForHarmonic(chosen),
  };
}

export function bestHarmonic(
  device: DeviceId,
  carrierHz: number,
  sampleRate = FALLBACK_SAMPLE_RATE,
  wave?: Waveform,
  station?: StationId,
): number {
  let bestK = wave === "square" ? 5 : 3;
  let bestScore = -Infinity;
  const ceiling = usableAudioCeiling(sampleRate);
  for (let k = 2; k <= 8; k++) {
    if (wave === "square" && k % 2 === 0) continue;
    const hz = carrierHz / k;
    if (hz < 9000 || hz > ceiling) continue;
    const score = radiationScore(device, hz) + 40 / k;
    if (score > bestScore) {
      bestScore = score;
      bestK = k;
    }
  }
  if (bestScore === -Infinity && station) {
    const valid = validHarmonics(station, sampleRate, wave);
    if (valid.length > 0) return valid[0]!;
  }
  return bestK;
}

export function formatHz(hz: number): string {
  if (hz >= 1000) {
    const khz = hz / 1000;
    const digits = Math.abs(khz * 100 - Math.round(khz * 100)) < 1e-6 ? 2 : 3;
    return `${khz.toFixed(hz % 1000 === 0 ? 0 : digits)} kHz`;
  }
  return `${hz.toFixed(0)} Hz`;
}

function junghansReason(
  family: string,
  useBoost: boolean,
  temporaryCity: boolean,
  timeZone: string,
  station: StationId,
  date = new Date(),
): string {
  if (family === "junghans-mega") {
    const residual = junghansResidualMinutes(timeZone, date);
    const fractional = residual > 0
      ? ` Crown position B adjusts the hour hand in whole-hour steps only, so also make a ${residual}-minute manual time adjustment.`
      : "";
    if (useBoost || junghansNeedsLocalAdjust(timeZone, station, date)) {
      return `Junghans Autoscan will lock to this transmitter and show its local time. After it locks, set the hour hand back to your local time zone.${fractional}`;
    }
    return `Junghans Autoscan listens across its transmitters. No city code is required.${fractional}`;
  }
  if (useBoost) return "Boost uses the easier Japan signal. Set the watch city for that signal, then set it back.";
  if (temporaryCity) return "This city setting cannot receive. Switch the watch city for one sync, then switch it back.";
  return "Using the signal this watch already listens for in the selected city.";
}

function nativeStations(supported: StationId[], group: StationGroup, timeZone: string): StationId[] {
  const inGroup = supported.filter((station) => STATIONS[station].group === group);
  if (group !== "europe") return inGroup.length > 0 ? inGroup : supported;
  const uk = timeZone === "Europe/London" || timeZone === "Europe/Dublin";
  const preferred = uk ? "msf" : "dcf77";
  if (inGroup.includes(preferred)) return [preferred];
  return inGroup.length > 0 ? inGroup : supported;
}

function bestProfile(device: DeviceId, stations: StationId[], sampleRate = FALLBACK_SAMPLE_RATE): AudioProfile {
  const ranked = stations
    .map((station) => profileFor(device, station, undefined, sampleRate))
    .sort((a, b) => profileScore(device, b) - profileScore(device, a) || a.station.localeCompare(b.station));
  return ranked[0] ?? profileFor(device, "jjy40", undefined, sampleRate);
}

function profileScore(device: DeviceId, profile: AudioProfile): number {
  return radiationScore(device, profile.baseHz) + 40 / profile.harmonic;
}

function radiationScore(device: DeviceId, hz: number): number {
  if (device === "wired") return 100 - Math.abs(hz - 20000) / 40;
  if (device === "phone") {
    if (hz > 18500) return 8;
    if (hz >= 12500 && hz <= 16500) return 94 - Math.abs(hz - 14500) / 400;
    if (hz >= 11000 && hz < 12500) return 70;
    return 45;
  }
  if (hz >= 15000 && hz <= 20000) return 80 - Math.abs(hz - 18000) / 400;
  return 50;
}
