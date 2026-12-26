import { zonedParts } from "./time";
import type { StationGroup } from "./types";

export interface LocationInfo {
  id: string;
  name: string;
  country: string;
  iso3: string;
  timeZone: string;
  aliases: string[];
  /** Station group a radio watch normally expects for this place. */
  region: StationGroup;
}

export const LOCATIONS: LocationInfo[] = [
  { id: "singapore", name: "Singapore", country: "Singapore", iso3: "SGP", timeZone: "Asia/Singapore", aliases: ["sg", "sin", "sgp"], region: "bpc" },
  { id: "hong-kong", name: "Hong Kong", country: "Hong Kong", iso3: "HKG", timeZone: "Asia/Hong_Kong", aliases: ["hkg", "hk"], region: "bpc" },
  { id: "beijing", name: "Beijing", country: "China", iso3: "CHN", timeZone: "Asia/Shanghai", aliases: ["bjs", "china", "shanghai", "chn"], region: "bpc" },
  { id: "taipei", name: "Taipei", country: "Taiwan", iso3: "TWN", timeZone: "Asia/Taipei", aliases: ["tpe", "taiwan", "twn"], region: "jjy" },
  { id: "tokyo", name: "Tokyo", country: "Japan", iso3: "JPN", timeZone: "Asia/Tokyo", aliases: ["tyo", "japan", "jpn"], region: "jjy" },
  { id: "osaka", name: "Osaka", country: "Japan", iso3: "JPN", timeZone: "Asia/Tokyo", aliases: ["japan", "jpn"], region: "jjy" },
  { id: "seoul", name: "Seoul", country: "South Korea", iso3: "KOR", timeZone: "Asia/Seoul", aliases: ["sel", "korea", "kor"], region: "jjy" },
  { id: "bangkok", name: "Bangkok", country: "Thailand", iso3: "THA", timeZone: "Asia/Bangkok", aliases: ["bkk", "tha"], region: "bpc" },
  { id: "kuala-lumpur", name: "Kuala Lumpur", country: "Malaysia", iso3: "MYS", timeZone: "Asia/Kuala_Lumpur", aliases: ["kul", "malaysia", "mys"], region: "bpc" },
  { id: "jakarta", name: "Jakarta", country: "Indonesia", iso3: "IDN", timeZone: "Asia/Jakarta", aliases: ["indonesia", "idn"], region: "bpc" },
  { id: "manila", name: "Manila", country: "Philippines", iso3: "PHL", timeZone: "Asia/Manila", aliases: ["philippines", "phl"], region: "bpc" },
  { id: "delhi", name: "New Delhi", country: "India", iso3: "IND", timeZone: "Asia/Kolkata", aliases: ["del", "india", "mumbai", "ind"], region: "bpc" },
  { id: "dubai", name: "Dubai", country: "United Arab Emirates", iso3: "ARE", timeZone: "Asia/Dubai", aliases: ["dxb", "uae", "are"], region: "europe" },
  { id: "sydney", name: "Sydney", country: "Australia", iso3: "AUS", timeZone: "Australia/Sydney", aliases: ["syd", "australia", "aus"], region: "jjy" },
  { id: "melbourne", name: "Melbourne", country: "Australia", iso3: "AUS", timeZone: "Australia/Melbourne", aliases: ["australia", "aus"], region: "jjy" },
  { id: "auckland", name: "Auckland", country: "New Zealand", iso3: "NZL", timeZone: "Pacific/Auckland", aliases: ["akl", "nzl"], region: "jjy" },
  { id: "london", name: "London", country: "United Kingdom", iso3: "GBR", timeZone: "Europe/London", aliases: ["lon", "uk", "england", "gbr"], region: "europe" },
  { id: "dublin", name: "Dublin", country: "Ireland", iso3: "IRL", timeZone: "Europe/Dublin", aliases: ["ireland", "irl"], region: "europe" },
  { id: "paris", name: "Paris", country: "France", iso3: "FRA", timeZone: "Europe/Paris", aliases: ["par", "france", "fra"], region: "europe" },
  { id: "berlin", name: "Berlin", country: "Germany", iso3: "DEU", timeZone: "Europe/Berlin", aliases: ["ber", "germany", "frankfurt", "deu"], region: "europe" },
  { id: "madrid", name: "Madrid", country: "Spain", iso3: "ESP", timeZone: "Europe/Madrid", aliases: ["spain", "esp"], region: "europe" },
  { id: "rome", name: "Rome", country: "Italy", iso3: "ITA", timeZone: "Europe/Rome", aliases: ["italy", "ita"], region: "europe" },
  { id: "amsterdam", name: "Amsterdam", country: "Netherlands", iso3: "NLD", timeZone: "Europe/Amsterdam", aliases: ["netherlands", "nld"], region: "europe" },
  { id: "zurich", name: "Zurich", country: "Switzerland", iso3: "CHE", timeZone: "Europe/Zurich", aliases: ["switzerland", "che"], region: "europe" },
  { id: "stockholm", name: "Stockholm", country: "Sweden", iso3: "SWE", timeZone: "Europe/Stockholm", aliases: ["sweden", "swe"], region: "europe" },
  { id: "athens", name: "Athens", country: "Greece", iso3: "GRC", timeZone: "Europe/Athens", aliases: ["greece", "grc"], region: "europe" },
  { id: "new-york", name: "New York", country: "United States", iso3: "USA", timeZone: "America/New_York", aliases: ["nyc", "usa", "eastern"], region: "wwvb" },
  { id: "chicago", name: "Chicago", country: "United States", iso3: "USA", timeZone: "America/Chicago", aliases: ["chi", "central", "usa"], region: "wwvb" },
  { id: "denver", name: "Denver", country: "United States", iso3: "USA", timeZone: "America/Denver", aliases: ["den", "mountain", "usa"], region: "wwvb" },
  { id: "los-angeles", name: "Los Angeles", country: "United States", iso3: "USA", timeZone: "America/Los_Angeles", aliases: ["lax", "pacific", "usa"], region: "wwvb" },
  { id: "toronto", name: "Toronto", country: "Canada", iso3: "CAN", timeZone: "America/Toronto", aliases: ["canada", "can"], region: "wwvb" },
  { id: "vancouver", name: "Vancouver", country: "Canada", iso3: "CAN", timeZone: "America/Vancouver", aliases: ["canada", "can"], region: "wwvb" },
  { id: "mexico-city", name: "Mexico City", country: "Mexico", iso3: "MEX", timeZone: "America/Mexico_City", aliases: ["mexico", "mex"], region: "wwvb" },
  { id: "sao-paulo", name: "São Paulo", country: "Brazil", iso3: "BRA", timeZone: "America/Sao_Paulo", aliases: ["brazil", "rio", "bra"], region: "wwvb" },
  { id: "honolulu", name: "Honolulu", country: "United States", iso3: "USA", timeZone: "Pacific/Honolulu", aliases: ["hawaii", "hnl", "usa"], region: "wwvb" },
  { id: "johannesburg", name: "Johannesburg", country: "South Africa", iso3: "ZAF", timeZone: "Africa/Johannesburg", aliases: ["south africa", "zaf"], region: "europe" },
  { id: "cairo", name: "Cairo", country: "Egypt", iso3: "EGY", timeZone: "Africa/Cairo", aliases: ["egypt", "egy"], region: "europe" },
  { id: "utc", name: "UTC", country: "Universal", iso3: "UTC", timeZone: "UTC", aliases: ["gmt", "zulu"], region: "europe" },
];

export function detectTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function locationForZone(timeZone: string): LocationInfo {
  const byId = LOCATIONS.find((location) => location.id === timeZone);
  if (byId) return byId;
  const exact = LOCATIONS.find((location) => location.timeZone === timeZone);
  if (exact) return exact;
  return {
    id: timeZone,
    name: timeZone.split("/").pop()?.replaceAll("_", " ") ?? timeZone,
    country: "Detected time zone",
    iso3: ZONE_ISO3[timeZone] ?? "UTC",
    timeZone,
    aliases: [timeZone.toLowerCase()],
    region: regionForZone(timeZone),
  };
}

const COUNTRY_CODES: Record<string, string> = {
  Singapore: "SG",
  "Hong Kong": "HK",
  China: "CN",
  Taiwan: "TW",
  Japan: "JP",
  "South Korea": "KR",
  Thailand: "TH",
  Malaysia: "MY",
  Indonesia: "ID",
  Philippines: "PH",
  India: "IN",
  "United Arab Emirates": "AE",
  Australia: "AU",
  "New Zealand": "NZ",
  "United Kingdom": "GB",
  Ireland: "IE",
  France: "FR",
  Germany: "DE",
  Spain: "ES",
  Italy: "IT",
  Netherlands: "NL",
  Switzerland: "CH",
  Sweden: "SE",
  Greece: "GR",
  "United States": "US",
  Canada: "CA",
  Mexico: "MX",
  Brazil: "BR",
  "South Africa": "ZA",
  Egypt: "EG",
};

const ZONE_ISO3: Record<string, string> = {
  "Asia/Singapore": "SGP",
  "Asia/Hong_Kong": "HKG",
  "Asia/Shanghai": "CHN",
  "Asia/Taipei": "TWN",
  "Asia/Tokyo": "JPN",
  "Asia/Seoul": "KOR",
  "Asia/Bangkok": "THA",
  "Asia/Kuala_Lumpur": "MYS",
  "Asia/Jakarta": "IDN",
  "Asia/Manila": "PHL",
  "Asia/Kolkata": "IND",
  "Asia/Dubai": "ARE",
  "Australia/Sydney": "AUS",
  "Australia/Melbourne": "AUS",
  "Pacific/Auckland": "NZL",
  "Europe/London": "GBR",
  "Europe/Dublin": "IRL",
  "Europe/Paris": "FRA",
  "Europe/Berlin": "DEU",
  "Europe/Madrid": "ESP",
  "Europe/Rome": "ITA",
  "Europe/Amsterdam": "NLD",
  "Europe/Zurich": "CHE",
  "Europe/Stockholm": "SWE",
  "Europe/Athens": "GRC",
  "America/New_York": "USA",
  "America/Chicago": "USA",
  "America/Denver": "USA",
  "America/Los_Angeles": "USA",
  "Pacific/Honolulu": "USA",
  "America/Toronto": "CAN",
  "America/Vancouver": "CAN",
  "America/Mexico_City": "MEX",
  "America/Sao_Paulo": "BRA",
  "Africa/Johannesburg": "ZAF",
  "Africa/Cairo": "EGY",
  UTC: "UTC",
};

const ZONE_FLAGS: Record<string, string> = {
  "Asia/Singapore": "SG",
  "Asia/Hong_Kong": "HK",
  "Asia/Shanghai": "CN",
  "Asia/Taipei": "TW",
  "Asia/Tokyo": "JP",
  "Asia/Seoul": "KR",
  "Asia/Bangkok": "TH",
  "Asia/Kuala_Lumpur": "MY",
  "Asia/Jakarta": "ID",
  "Asia/Manila": "PH",
  "Asia/Kolkata": "IN",
  "Asia/Dubai": "AE",
  "Australia/Sydney": "AU",
  "Australia/Melbourne": "AU",
  "Pacific/Auckland": "NZ",
  "Europe/London": "GB",
  "Europe/Dublin": "IE",
  "Europe/Paris": "FR",
  "Europe/Berlin": "DE",
  "Europe/Madrid": "ES",
  "Europe/Rome": "IT",
  "Europe/Amsterdam": "NL",
  "Europe/Zurich": "CH",
  "Europe/Stockholm": "SE",
  "Europe/Athens": "GR",
  "America/New_York": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Los_Angeles": "US",
  "Pacific/Honolulu": "US",
  "America/Toronto": "CA",
  "America/Vancouver": "CA",
  "America/Mexico_City": "MX",
  "America/Sao_Paulo": "BR",
  "Africa/Johannesburg": "ZA",
  "Africa/Cairo": "EG",
};

export function countryCodeFor(location: LocationInfo): string | undefined {
  return COUNTRY_CODES[location.country] ?? ZONE_FLAGS[location.timeZone];
}

export function flagEmoji(location: LocationInfo): string {
  const code = countryCodeFor(location);
  if (!code || code.length !== 2) return "🌐";
  return String.fromCodePoint(...[...code.toUpperCase()].map((char) => 127397 + char.charCodeAt(0)));
}

export function findLocation(query: string): LocationInfo | undefined {
  const needle = query.trim().toLowerCase();
  if (!needle) return undefined;
  return LOCATIONS.find((location) => {
    const hay = [location.id, location.name, location.country, location.iso3, location.timeZone, ...location.aliases].join(" ").toLowerCase();
    return hay.includes(needle);
  });
}

export function searchLocations(query: string, now = new Date()): LocationInfo[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = tokens.length === 0
    ? LOCATIONS
    : LOCATIONS.filter((location) => {
      const hay = [location.id, location.name, location.country, location.iso3, location.timeZone, ...location.aliases].join(" ").toLowerCase();
      return tokens.every((token) => hay.includes(token));
    });
  return sortLocationsByOffset(matches, now);
}

export function sortLocationsByOffset(locations: LocationInfo[], now = new Date()): LocationInfo[] {
  return [...locations].sort((a, b) => {
    const delta = zonedParts(now, a.timeZone).offsetMin - zonedParts(now, b.timeZone).offsetMin;
    return delta || a.name.localeCompare(b.name);
  });
}

export function zoneOf(loc: string): string {
  return locationForZone(loc).timeZone;
}

export function isKnownLocation(loc: string): boolean {
  return LOCATIONS.some((location) => location.id === loc || location.timeZone === loc);
}

export function offsetLabel(timeZone: string, now = new Date()): string {
  const minutes = zonedParts(now, zoneOf(timeZone)).offsetMin;
  const sign = minutes >= 0 ? "+" : "−";
  const abs = Math.abs(minutes);
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  return mm === 0 ? `UTC${sign}${hh}` : `UTC${sign}${hh}:${String(mm).padStart(2, "0")}`;
}

function regionForZone(timeZone: string): StationGroup {
  if (timeZone.startsWith("America/") || timeZone.startsWith("Pacific/Honolulu") || timeZone === "US/Eastern") return "wwvb";
  if (timeZone === "Asia/Tokyo" || timeZone === "Asia/Seoul" || timeZone === "Asia/Taipei" || timeZone.startsWith("Australia/")) return "jjy";
  if (
    timeZone === "Asia/Singapore" ||
    timeZone === "Asia/Hong_Kong" ||
    timeZone === "Asia/Shanghai" ||
    timeZone === "Asia/Chongqing" ||
    timeZone.startsWith("Asia/")
  ) {
    return "bpc";
  }
  return "europe";
}
