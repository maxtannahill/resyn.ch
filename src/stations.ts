import { encodeBpc } from "./encoders/bpc";
import { encodeDcf77 } from "./encoders/dcf77";
import { encodeJjy } from "./encoders/jjy";
import { encodeMsf } from "./encoders/msf";
import { encodeWwvb } from "./encoders/wwvb";
import { addMinutes, utcDayStart, zonedParts } from "./time";
import type { Frame, StationGroup, StationId, ZonedParts } from "./types";

export interface StationInfo {
  id: StationId;
  group: StationGroup;
  name: string;
  shortName: string;
  carrierHz: number;
  carrierLabel: string;
  region: string;
  timeZone: string;
  timeLabel: string;
  announceNext: boolean;
}

export const STATIONS: Record<StationId, StationInfo> = {
  jjy40: {
    id: "jjy40",
    group: "jjy",
    name: "JJY 40 kHz",
    shortName: "JJY 40",
    carrierHz: 40000,
    carrierLabel: "40 kHz",
    region: "Japan, Fukushima",
    timeZone: "Asia/Tokyo",
    timeLabel: "Japan Standard Time",
    announceNext: false,
  },
  jjy60: {
    id: "jjy60",
    group: "jjy",
    name: "JJY 60 kHz",
    shortName: "JJY 60",
    carrierHz: 60000,
    carrierLabel: "60 kHz",
    region: "Japan, Kyushu",
    timeZone: "Asia/Tokyo",
    timeLabel: "Japan Standard Time",
    announceNext: false,
  },
  wwvb: {
    id: "wwvb",
    group: "wwvb",
    name: "WWVB 60 kHz",
    shortName: "WWVB",
    carrierHz: 60000,
    carrierLabel: "60 kHz",
    region: "United States, Colorado",
    timeZone: "UTC",
    timeLabel: "UTC",
    announceNext: false,
  },
  dcf77: {
    id: "dcf77",
    group: "europe",
    name: "DCF77 77.5 kHz",
    shortName: "DCF77",
    carrierHz: 77500,
    carrierLabel: "77.5 kHz",
    region: "Germany, Mainflingen",
    timeZone: "Europe/Berlin",
    timeLabel: "Central European Time",
    announceNext: true,
  },
  msf: {
    id: "msf",
    group: "europe",
    name: "MSF 60 kHz",
    shortName: "MSF",
    carrierHz: 60000,
    carrierLabel: "60 kHz",
    region: "United Kingdom, Anthorn",
    timeZone: "Europe/London",
    timeLabel: "UK civil time",
    announceNext: true,
  },
  bpc: {
    id: "bpc",
    group: "bpc",
    name: "BPC 68.5 kHz",
    shortName: "BPC",
    carrierHz: 68500,
    carrierLabel: "68.5 kHz",
    region: "China, Shangqiu",
    timeZone: "Asia/Shanghai",
    timeLabel: "China Standard Time",
    announceNext: false,
  },
};

export const STATION_IDS = Object.keys(STATIONS) as StationId[];

export function stationsInGroup(group: StationGroup): StationId[] {
  return STATION_IDS.filter((id) => STATIONS[id].group === group);
}

const frameCache = new Map<string, Frame>();
let frameBuilds = 0;

export function frameBuildCount(): number {
  return frameBuilds;
}

export function resetFrameCache(): void {
  frameCache.clear();
  frameBuilds = 0;
}

export function frameAt(stationId: StationId, date: Date, offsetMs = 0): { frame: Frame; parts: ZonedParts; reference: Date } {
  const reference = new Date(date.getTime() + offsetMs);
  const cacheKey = `${stationId}:${Math.floor(reference.getTime() / 60000)}`;
  const cached = frameCache.get(cacheKey);
  const built = cached ? { frame: cached, parts: partsFor(stationId, reference), reference } : buildFrame(stationId, reference);
  if (!cached) {
    frameCache.set(cacheKey, built.frame);
    if (frameCache.size > 24) {
      const oldest = frameCache.keys().next().value;
      if (oldest) frameCache.delete(oldest);
    }
  }
  return built;
}

function partsFor(stationId: StationId, reference: Date): ZonedParts {
  const station = STATIONS[stationId];
  const encodeInstant = station.announceNext ? addMinutes(reference, 1) : reference;
  if (stationId === "wwvb") return zonedParts(reference, "UTC");
  return zonedParts(encodeInstant, station.timeZone);
}

function buildFrame(stationId: StationId, reference: Date): { frame: Frame; parts: ZonedParts; reference: Date } {
  frameBuilds += 1;
  const station = STATIONS[stationId];
  const encodeInstant = station.announceNext ? addMinutes(reference, 1) : reference;
  const parts = zonedParts(encodeInstant, station.timeZone);

  if (stationId === "jjy40" || stationId === "jjy60") {
    return { frame: encodeJjy(parts), parts, reference };
  }
  if (stationId === "wwvb") {
    const utc = zonedParts(reference, "UTC");
    const dayStart = utcDayStart(reference);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    return {
      frame: encodeWwvb(utc, {
        dstAtDayStart: zonedParts(dayStart, "America/New_York").isDST,
        dstAtDayEnd: zonedParts(dayEnd, "America/New_York").isDST,
      }),
      parts: utc,
      reference,
    };
  }
  if (stationId === "dcf77") {
    const current = zonedParts(reference, "Europe/Berlin");
    const later = zonedParts(addMinutes(reference, 60), "Europe/Berlin");
    return {
      frame: encodeDcf77(parts, { announceChange: later.isDST !== current.isDST }),
      parts,
      reference,
    };
  }
  if (stationId === "msf") {
    const warning = msfSummerWarning(reference);
    return { frame: encodeMsf(parts, { summerTimeWarning: warning }), parts, reference };
  }
  return { frame: encodeBpc(parts, parts.second - (parts.second % 20)), parts, reference };
}

function msfSummerWarning(reference: Date): boolean {
  const now = zonedParts(reference, "Europe/London");
  for (let minute = 1; minute <= 61; minute++) {
    const future = zonedParts(addMinutes(reference, minute), "Europe/London");
    if (future.isDST !== now.isDST) return true;
  }
  return false;
}
