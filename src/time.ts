import type { ZonedParts } from "./types";

const formatterCache = new Map<string, Intl.DateTimeFormat>();
const partsCache = new Map<string, {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: string;
}>();
const zonedCache = new Map<string, ZonedParts>();

function cachedFormatter(timeZone: string, optionsKey: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${timeZone}|${optionsKey}`;
  const cached = formatterCache.get(key);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat(optionsKey.startsWith("en-GB") ? "en-GB" : "en-US", options);
  formatterCache.set(key, formatter);
  return formatter;
}

const WEEKDAY: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function dayOfYear(year: number, month: number, day: number): number {
  const lengths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let total = day;
  for (let i = 0; i < month - 1; i++) total += lengths[i] ?? 0;
  return total;
}

export function zoneOffsetMin(date: Date, timeZone: string): number {
  const parts = formatParts(date, timeZone);
  const asUTC = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  const whole = Math.floor(date.getTime() / 1000) * 1000;
  return Math.round((asUTC - whole) / 60000);
}

export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const second = Math.floor(date.getTime() / 1000);
  const key = `${timeZone}|${second}`;
  const cached = zonedCache.get(key);
  if (cached) return cached;
  const raw = formatParts(date, timeZone);
  const offsetMin = zoneOffsetMin(date, timeZone);
  const isDST = isSummerTime(date, timeZone);
  const parts = {
    ...raw,
    dow: WEEKDAY[raw.weekday] ?? 0,
    doy: dayOfYear(raw.year, raw.month, raw.day),
    isDST,
    offsetMin,
  };
  zonedCache.set(key, parts);
  if (zonedCache.size > 128) {
    const oldest = zonedCache.keys().next().value;
    if (oldest) zonedCache.delete(oldest);
  }
  return parts;
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

/** True when the IANA zone is observing summer time on this instant. */
export function isSummerTime(date: Date, timeZone: string): boolean {
  const year = formatParts(date, timeZone).year;
  const january = zoneOffsetMin(new Date(Date.UTC(year, 0, 1, 12, 0, 0)), timeZone);
  const july = zoneOffsetMin(new Date(Date.UTC(year, 6, 1, 12, 0, 0)), timeZone);
  return zoneOffsetMin(date, timeZone) > Math.min(january, july);
}

export function summerTimeLabel(date: Date, timeZone: string): "SUMMER" | "STD" {
  return isSummerTime(date, timeZone) ? "SUMMER" : "STD";
}

/** Instant of 00:00 UTC on the UTC calendar day containing `date`. */
export function utcDayStart(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function formatParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: string;
} {
  const secondKey = Math.floor(date.getTime() / 1000);
  const cached = partsCache.get(`${timeZone}|${secondKey}`);
  if (cached) return cached;
  const fmt = cachedFormatter(timeZone, "en-US|parts", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
  });
  const bag: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) bag[part.type] = part.value;
  const parts = {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour: Number(bag.hour),
    minute: Number(bag.minute),
    second: Number(bag.second),
    weekday: bag.weekday ?? "Sun",
  };
  partsCache.set(`${timeZone}|${secondKey}`, parts);
  if (partsCache.size > 128) {
    const oldest = partsCache.keys().next().value;
    if (oldest) partsCache.delete(oldest);
  }
  return parts;
}

export function formatClock(date: Date, timeZone: string): string {
  return cachedFormatter(timeZone, "en-GB|clock", {
    timeZone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

export function formatDate(date: Date, timeZone: string): string {
  return cachedFormatter(timeZone, "en-GB|date", {
    timeZone,
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}
