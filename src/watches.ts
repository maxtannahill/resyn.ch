import type { StationGroup, StationId } from "./types";
import { stationsInGroup } from "./stations";
import { LOCATIONS } from "./locations";
import { officialHomeCity, officialListenCity } from "./cityTables";
import { zonedParts } from "./time";

export type WatchFamily =
  | "citizen-h800"
  | "citizen-h145"
  | "citizen-e660"
  | "citizen-u680"
  | "citizen-h874"
  | "casio-square"
  | "casio-gmw"
  | "casio-mtg"
  | "casio-frogman"
  | "casio-oceanus-t200"
  | "casio-oceanus-s7000"
  | "casio-oceanus-p2000"
  | "casio-lineage"
  | "casio-prw-61"
  | "casio-prw-35"
  | "casio-wva-m630"
  | "casio-wvq-m410"
  | "seiko"
  | "junghans-mega"
  | "generic";

export type CitySelection = "city-code" | "utc-offset" | "autoscan";

export interface WatchModel {
  id: string;
  brand: string;
  name: string;
  model: string;
  calibre: string;
  family: WatchFamily;
  stations: StationId[];
  keywords: string[];
  antenna: string;
  receptionDuration: string;
  pairingRestriction: string;
  citySelection: CitySelection;
  flagship?: boolean;
}

export const WATCH_ALIASES: Record<string, string> = {
  "casio-protrek": "casio-prw-61",
  "casio-protrek-prw": "casio-prw-61",
  "casio-waveceptor": "casio-wva-m630",
  "casio-waveceptor-wva": "casio-wva-m630",
  "seiko-7b-8b": "seiko-8b63",
  "seiko-radio-sync": "seiko-8b63",
};

export function canonicalWatchId(id: string): string {
  return WATCH_ALIASES[id] ?? id;
}

const CITIZEN_WORLD: StationId[] = ["jjy40", "jjy60", "wwvb", "dcf77", "bpc"];
const CASIO_MB6: StationId[] = ["jjy40", "jjy60", "wwvb", "dcf77", "msf", "bpc"];
const SEIKO_8B63: StationId[] = ["jjy40", "jjy60", "wwvb", "dcf77", "msf", "bpc"];
const SEIKO_8B92: StationId[] = ["jjy40", "jjy60", "wwvb", "dcf77", "bpc"];
const SEIKO_7B26: StationId[] = ["jjy40", "jjy60", "wwvb", "dcf77"];
const JUNGHANS_MEGA: StationId[] = ["jjy40", "jjy60", "wwvb", "dcf77", "msf"];
const CITIZEN_PAIRING = "";
const CASIO_UNPAIR = "Delete the phone pairing before radio reception.";
const CASIO_GMW_LINK = "Press any button to end an active phone connection. Auto-receive is disabled while connected. Delete pairing only if you need to unpair the watch.";
const NO_PAIRING = "";

export const WATCHES: WatchModel[] = [
  {
    id: "citizen-at8020-54l",
    brand: "Citizen",
    name: "Blue Angels World Chronograph A-T",
    model: "AT8020-54L",
    calibre: "H800",
    family: "citizen-h800",
    stations: CITIZEN_WORLD,
    keywords: ["blue angels", "at8020", "h800", "citizen"],
    antenna: "9 o'clock",
    receptionDuration: "2–30 minutes",
    pairingRestriction: CITIZEN_PAIRING,
    citySelection: "city-code",
    flagship: true,
  },
  {
    id: "citizen-at8185-62e",
    brand: "Citizen",
    name: "Attesa ACT Line",
    model: "AT8185-62E",
    calibre: "H800",
    family: "citizen-h800",
    stations: CITIZEN_WORLD,
    keywords: ["attesa", "at8185", "h800"],
    antenna: "9 o'clock",
    receptionDuration: "2–30 minutes",
    pairingRestriction: CITIZEN_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "citizen-jy8078-01l",
    brand: "Citizen",
    name: "Promaster Skyhawk A-T Blue Angels",
    model: "JY8078-01L",
    calibre: "U680",
    family: "citizen-u680",
    stations: CITIZEN_WORLD,
    keywords: ["skyhawk", "jy8078", "u680", "blue angels"],
    antenna: "9 o'clock",
    receptionDuration: "2–15 minutes",
    pairingRestriction: CITIZEN_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "citizen-cb5887-55h",
    brand: "Citizen",
    name: "PCAT",
    model: "CB5887-55H",
    calibre: "E660",
    family: "citizen-e660",
    stations: CITIZEN_WORLD,
    keywords: ["pcat", "cb5887", "e660"],
    antenna: "7 o'clock",
    receptionDuration: "2–15 minutes",
    pairingRestriction: CITIZEN_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "citizen-cb5921-59x",
    brand: "Citizen",
    name: "Promaster Land",
    model: "CB5921-59X",
    calibre: "E660",
    family: "citizen-e660",
    stations: CITIZEN_WORLD,
    keywords: ["promaster land", "cb5921", "e660"],
    antenna: "7 o'clock",
    receptionDuration: "2–15 minutes",
    pairingRestriction: CITIZEN_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "citizen-by1010-57l",
    brand: "Citizen",
    name: "Tsuki-yomi A-T",
    model: "BY1010-57L",
    calibre: "H874",
    family: "citizen-h874",
    stations: CITIZEN_WORLD,
    keywords: ["tsuki", "by1010", "h874", "moon"],
    antenna: "9 o'clock",
    receptionDuration: "2–30 minutes",
    pairingRestriction: CITIZEN_PAIRING,
    citySelection: "utc-offset",
  },
  {
    id: "citizen-cb0300-53l",
    brand: "Citizen",
    name: "Collection World Time A-T",
    model: "CB0300-53L",
    calibre: "H145",
    family: "citizen-h145",
    stations: CITIZEN_WORLD,
    keywords: ["cb0300", "h145", "world time"],
    antenna: "9 o'clock",
    receptionDuration: "2–15 minutes",
    pairingRestriction: CITIZEN_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "casio-ocw-t200",
    brand: "Casio",
    name: "Oceanus T200",
    model: "OCW-T200",
    calibre: "5596",
    family: "casio-oceanus-t200",
    stations: CASIO_MB6,
    keywords: ["oceanus", "ocw-t200"],
    antenna: "12 o'clock",
    receptionDuration: "2–10 minutes (up to 20)",
    pairingRestriction: CASIO_UNPAIR,
    citySelection: "utc-offset",
  },
  {
    id: "casio-ocw-s7000",
    brand: "Casio",
    name: "Oceanus Manta",
    model: "OCW-S7000",
    calibre: "5701",
    family: "casio-oceanus-s7000",
    stations: CASIO_MB6,
    keywords: ["manta", "ocw-s7000", "oceanus"],
    antenna: "12 o'clock",
    receptionDuration: "2–10 minutes (up to 20)",
    pairingRestriction: CASIO_UNPAIR,
    citySelection: "city-code",
  },
  {
    id: "casio-ocw-p2000",
    brand: "Casio",
    name: "Oceanus Cachalot",
    model: "OCW-P2000",
    calibre: "5624",
    family: "casio-oceanus-p2000",
    stations: CASIO_MB6,
    keywords: ["cachalot", "ocw-p2000", "oceanus"],
    antenna: "12 o'clock",
    receptionDuration: "2–10 minutes (up to 20)",
    pairingRestriction: CASIO_UNPAIR,
    citySelection: "city-code",
  },
  {
    id: "casio-gw-m5610u",
    brand: "Casio",
    name: "G-Shock",
    model: "GW-M5610U",
    calibre: "3495",
    family: "casio-square",
    stations: CASIO_MB6,
    keywords: ["g-shock", "5610", "gw-m5610"],
    antenna: "12 o'clock",
    receptionDuration: "2–10 minutes (up to 20)",
    pairingRestriction: NO_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "casio-gmw-b5000",
    brand: "Casio",
    name: "G-Shock Full Metal",
    model: "GMW-B5000",
    calibre: "3459",
    family: "casio-gmw",
    stations: CASIO_MB6,
    keywords: ["gmw-b5000", "g-shock", "bluetooth"],
    antenna: "12 o'clock",
    receptionDuration: "2–10 minutes (up to 20)",
    pairingRestriction: CASIO_GMW_LINK,
    citySelection: "city-code",
  },
  {
    id: "casio-mtg-b3000",
    brand: "Casio",
    name: "G-Shock MT-G",
    model: "MTG-B3000",
    calibre: "5672",
    family: "casio-mtg",
    stations: CASIO_MB6,
    keywords: ["mtg-b3000", "mt-g"],
    antenna: "12 o'clock",
    receptionDuration: "2–10 minutes (up to 20)",
    pairingRestriction: CASIO_UNPAIR,
    citySelection: "utc-offset",
  },
  {
    id: "casio-gwf-a1000",
    brand: "Casio",
    name: "G-Shock Frogman",
    model: "GWF-A1000",
    calibre: "5623",
    family: "casio-frogman",
    stations: CASIO_MB6,
    keywords: ["frogman", "gwf-a1000"],
    antenna: "12 o'clock",
    receptionDuration: "2–10 minutes (up to 20)",
    pairingRestriction: CASIO_UNPAIR,
    citySelection: "utc-offset",
  },
  {
    id: "casio-liw-m700d",
    brand: "Casio",
    name: "Lineage",
    model: "LIW-M700D",
    calibre: "5174",
    family: "casio-lineage",
    stations: CASIO_MB6,
    keywords: ["lineage", "liw-m700"],
    antenna: "12 o'clock",
    receptionDuration: "2–10 minutes (up to 20)",
    pairingRestriction: NO_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "casio-prw-61",
    brand: "Casio",
    name: "Pro Trek",
    model: "PRW-61",
    calibre: "5673",
    family: "casio-prw-61",
    stations: CASIO_MB6,
    keywords: ["pro trek", "protrek", "prw", "prw-61", "casio"],
    antenna: "12 o'clock",
    receptionDuration: "2–10 minutes (up to 20)",
    pairingRestriction: NO_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "casio-prw-35",
    brand: "Casio",
    name: "Pro Trek",
    model: "PRW-35",
    calibre: "3490",
    family: "casio-prw-35",
    stations: CASIO_MB6,
    keywords: ["pro trek", "protrek", "prw", "prw-35", "casio"],
    antenna: "12 o'clock",
    receptionDuration: "2–10 minutes (up to 20)",
    pairingRestriction: NO_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "casio-wva-m630",
    brand: "Casio",
    name: "Wave Ceptor",
    model: "WVA-M630",
    calibre: "5161",
    family: "casio-wva-m630",
    stations: CASIO_MB6,
    keywords: ["wave ceptor", "waveceptor", "wva-m630", "casio"],
    antenna: "12 o'clock",
    receptionDuration: "3–8 minutes (up to 16)",
    pairingRestriction: NO_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "casio-wvq-m410",
    brand: "Casio",
    name: "Wave Ceptor",
    model: "WVQ-M410",
    calibre: "5174",
    family: "casio-wvq-m410",
    stations: CASIO_MB6,
    keywords: ["wave ceptor", "waveceptor", "wvq-m410", "casio"],
    antenna: "12 o'clock",
    receptionDuration: "2–10 minutes (up to 20)",
    pairingRestriction: NO_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "seiko-8b63",
    brand: "Seiko",
    name: "Brightz World Time",
    model: "Brightz",
    calibre: "8B63",
    family: "seiko",
    stations: SEIKO_8B63,
    keywords: ["seiko", "brightz", "8b63", "world time", "radio wave"],
    antenna: "9 o'clock",
    receptionDuration: "up to 12 minutes",
    pairingRestriction: NO_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "seiko-8b92",
    brand: "Seiko",
    name: "Brightz Chronograph",
    model: "Brightz Chronograph",
    calibre: "8B92",
    family: "seiko",
    stations: SEIKO_8B92,
    keywords: ["seiko", "brightz", "8b92", "chronograph", "radio wave"],
    antenna: "9 o'clock",
    receptionDuration: "up to 12 minutes",
    pairingRestriction: NO_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "seiko-7b26",
    brand: "Seiko",
    name: "Selection / Spirit",
    model: "Selection / Spirit",
    calibre: "7B26",
    family: "seiko",
    stations: SEIKO_7B26,
    keywords: ["seiko", "selection", "spirit", "7b26", "radio wave"],
    antenna: "9 o'clock",
    receptionDuration: "up to 12 minutes",
    pairingRestriction: NO_PAIRING,
    citySelection: "city-code",
  },
  {
    id: "junghans-mega-j101",
    brand: "Junghans",
    name: "Max Bill / Meister MEGA",
    model: "MEGA",
    calibre: "J101.65",
    family: "junghans-mega",
    stations: JUNGHANS_MEGA,
    keywords: ["junghans", "max bill", "meister", "mega", "j101"],
    antenna: "9 o'clock",
    receptionDuration: "a few minutes",
    pairingRestriction: NO_PAIRING,
    citySelection: "autoscan",
  },
  {
    id: "junghans-mega-solar",
    brand: "Junghans",
    name: "Max Bill / Meister MEGA Solar",
    model: "MEGA Solar",
    calibre: "J101.85",
    family: "junghans-mega",
    stations: JUNGHANS_MEGA,
    keywords: ["junghans", "max bill", "meister", "mega solar", "j101.85", "solar"],
    antenna: "9 o'clock",
    receptionDuration: "a few minutes",
    pairingRestriction: NO_PAIRING,
    citySelection: "autoscan",
  },
  {
    id: "generic",
    brand: "Other",
    name: "Any radio-controlled watch",
    model: "Radio watch",
    calibre: "—",
    family: "generic",
    stations: CASIO_MB6,
    keywords: ["generic", "other", "custom", "radio watch"],
    antenna: "the side named in the watch manual",
    receptionDuration: "a few minutes",
    pairingRestriction: NO_PAIRING,
    citySelection: "city-code",
  },
];

export interface UnsupportedHomeOffset {
  targetOffsetMinutes: number;
  cityOffsetMinutes: number;
  deltaMinutes: number;
}

export interface CityChoice {
  code: string;
  label: string;
  hint: string;
  group: StationGroup;
  receives: boolean;
  unsupportedHomeOffset?: UnsupportedHomeOffset;
}

export function watchById(id: string): WatchModel {
  const canonical = canonicalWatchId(id);
  return WATCHES.find((watch) => watch.id === canonical) ?? WATCHES[WATCHES.length - 1]!;
}

export function searchWatches(query: string): WatchModel[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return WATCHES;
  return WATCHES.filter((watch) => {
    const hay = [watch.id, watch.brand, watch.name, watch.model, watch.calibre, ...watch.keywords].join(" ").toLowerCase();
    return tokens.every((token) => hay.includes(token));
  });
}

export interface WatchBrandGroup {
  brand: string;
  watches: WatchModel[];
}

export function groupWatchesByBrand(watches: WatchModel[]): WatchBrandGroup[] {
  const groups = new Map<string, WatchModel[]>();
  for (const watch of watches) {
    const list = groups.get(watch.brand) ?? [];
    list.push(watch);
    groups.set(watch.brand, list);
  }
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  return [...groups.entries()]
    .sort(([brandA], [brandB]) => collator.compare(brandA, brandB))
    .map(([brand, grouped]) => ({
      brand,
      watches: [...grouped].sort((left, right) => collator.compare(left.model, right.model) || collator.compare(left.name, right.name)),
    }));
}

export function watchSupports(watch: WatchModel, station: StationId): boolean {
  return watch.stations.includes(station);
}

export function supportedGroups(watch: WatchModel): StationGroup[] {
  const groups: StationGroup[] = [];
  for (const station of watch.stations) {
    const group = station === "jjy40" || station === "jjy60" ? "jjy" : station === "msf" || station === "dcf77" ? "europe" : station;
    if (!groups.includes(group)) groups.push(group);
  }
  return groups;
}

export function stationsForGroup(watch: WatchModel, group: StationGroup): StationId[] {
  return stationsInGroup(group).filter((station) => watch.stations.includes(station));
}

/** City the watch should use at home, before any temporary station change. */
export function homeCity(watch: WatchModel, timeZone: string, locationName: string, date = new Date()): CityChoice {
  return cityForPlace(watch, timeZone, locationName, date);
}

/** City that makes the watch listen for the chosen station group. */
export function listenCity(watch: WatchModel, group: StationGroup, timeZone: string, locationName: string, date = new Date()): CityChoice {
  const home = homeCity(watch, timeZone, locationName, date);
  if (home.receives && home.group === group) return home;
  return officialListenCity(watch, group);
}

function cityForPlace(watch: WatchModel, timeZone: string, locationName: string, date = new Date()): CityChoice {
  return officialHomeCity(watch, timeZone, locationName, date);
}

function resolvePlace(timeZone: string, locationName: string): string | null {
  const name = locationName.trim().toLowerCase();
  const named = LOCATIONS.find((location) => location.name.toLowerCase() === name || location.id === name);
  if (named) return named.id;
  const zoned = LOCATIONS.filter((location) => location.timeZone === timeZone);
  if (zoned.length === 1) return zoned[0]!.id;
  const hinted = zoned.find((location) => name.includes(location.name.toLowerCase()) || name.includes(location.id));
  return hinted?.id ?? zoned[0]?.id ?? null;
}

function unmatchedHome(timeZone: string, locationName: string): CityChoice {
  return {
    code: "HOME",
    label: locationName || timeZone,
    hint: "this place has no matching city on the watch",
    group: regionFromZone(timeZone),
    receives: false,
  };
}

function genericStationCity(group: StationGroup): CityChoice {
  if (group === "jjy") return { code: "TYO", label: "Tokyo", hint: "Japan time signal", group, receives: true };
  if (group === "bpc") return { code: "HKG", label: "Hong Kong", hint: "China time signal", group, receives: true };
  if (group === "wwvb") return { code: "NYC", label: "New York", hint: "US time signal", group, receives: true };
  return { code: "LON", label: "London", hint: "European time signal", group: "europe", receives: true };
}

function genericHomeCity(timeZone: string, locationName: string): CityChoice {
  const city = genericStationCity(regionFromZone(timeZone));
  const cityOffset = city.code === "TYO" ? 540 : city.code === "HKG" ? 480 : city.code === "NYC" ? -300 : 0;
  if (cityOffset === standardOffsetMinutes(timeZone)) return city;
  return {
    code: "HOME",
    label: locationName || timeZone,
    hint: "set the city back to your home city after the sync",
    group: city.group,
    receives: false,
  };
}

function junghansCity(timeZone: string): CityChoice {
  const group = regionFromZone(timeZone);
  if (group === "bpc") {
    return { code: "JST", label: "Japan", hint: "Autoscan, no city code", group: "jjy", receives: false };
  }
  return junghansStationCity(group);
}

function junghansStationCity(group: StationGroup): CityChoice {
  if (group === "jjy") return { code: "JST", label: "Japan", hint: "Autoscan, no city code", group, receives: true };
  if (group === "wwvb") return { code: "USA", label: "United States", hint: "Autoscan, no city code", group, receives: true };
  return { code: "EUR", label: "Europe", hint: "Autoscan, no city code", group: "europe", receives: true };
}

function canonicalCity(watch: WatchModel, group: StationGroup): CityChoice {
  if (watch.family === "generic") return genericStationCity(group);
  if (watch.family === "junghans-mega") return junghansStationCity(group);
  if (watch.citySelection === "utc-offset" && watch.family.startsWith("casio")) {
    if (group === "jjy") return offsetCity("+9", "Tokyo", "jjy");
    if (group === "bpc") return offsetCity("+8", "Hong Kong", "bpc");
    if (group === "wwvb") return offsetCity("−5", "New York", "wwvb");
    return offsetCity("0", "London", "europe");
  }
  if (watch.family.startsWith("casio")) {
    if (group === "jjy") return casio("TYO", "Tokyo", true, "jjy");
    if (group === "bpc") return casio("HKG", "Hong Kong", true, "bpc");
    if (group === "wwvb") return casio("NYC", "New York", true, "wwvb");
    return casio("LON", "London", true, "europe");
  }
  if (watch.family === "seiko") {
    if (group === "jjy") return seiko("TYO", "Tokyo", "jjy");
    if (group === "bpc") return seiko("BJS", "Beijing", "bpc");
    if (group === "wwvb") return seiko("NYC", "New York", "wwvb");
    return seiko("LON", "London", "europe");
  }
  if (watch.family === "citizen-u680") {
    if (group === "jjy") return sky("TYO", "Tokyo", "jjy");
    if (group === "bpc") return sky("HKG", "Hong Kong", "bpc");
    if (group === "wwvb") return sky("NYC", "New York", "wwvb");
    return sky("LON", "London", "europe");
  }
  if (watch.family === "citizen-h874") {
    if (group === "jjy") return tsuki("+9", "Japan", "jjy");
    if (group === "bpc") return tsuki("+8", "China", "bpc");
    if (group === "wwvb") return tsuki("−5", "United States", "wwvb");
    return tsuki("0", "Germany", "europe");
  }
  if (watch.family === "citizen-e660") {
    if (group === "jjy") return ring("TYO", "Tokyo", "22-second mark", "jjy");
    if (group === "bpc") return ring("BJS", "Beijing / Hong Kong", "20-second mark", "bpc");
    if (group === "wwvb") return ring("NYC", "New York", "47-second mark", "wwvb");
    return ring("LON", "London", "0-second mark", "europe");
  }
  if (group === "jjy") return ring("TYO", "Tokyo", "23-second mark", "jjy");
  if (group === "bpc") return ring("BJS/HKG", "Beijing / Hong Kong", "21-second mark", "bpc");
  if (group === "wwvb") return ring("NYC", "New York", "49-second mark", "wwvb");
  return ring("LON", "London", "0-second mark", "europe");
}

const RING_CITIES: Record<string, CityChoice> = {
  singapore: ring("BJS/HKG", "Beijing / Hong Kong", "21-second mark", "bpc"),
  "hong-kong": ring("BJS/HKG", "Beijing / Hong Kong", "21-second mark", "bpc"),
  beijing: ring("BJS/HKG", "Beijing / Hong Kong", "21-second mark", "bpc"),
  taipei: ring("TPE", "Taipei", "city mark", "jjy"),
  tokyo: ring("TYO", "Tokyo", "23-second mark", "jjy"),
  osaka: ring("TYO", "Tokyo", "23-second mark", "jjy"),
  seoul: ring("SEL", "Seoul", "city mark", "jjy"),
  bangkok: ring("BKK", "Bangkok", "18-second mark", "bpc"),
  "kuala-lumpur": ring("KUL", "Kuala Lumpur", "city mark", "bpc"),
  jakarta: ring("JKT", "Jakarta", "city mark", "bpc"),
  manila: ring("MNL", "Manila", "city mark", "bpc"),
  delhi: ring("DEL", "New Delhi", "city mark", "bpc"),
  dubai: ring("DXB", "Dubai", "9-second mark", "europe"),
  sydney: ring("SYD", "Sydney", "28-second mark", "jjy"),
  melbourne: ring("MEL", "Melbourne", "city mark", "jjy"),
  auckland: ring("AKL", "Auckland", "32-second mark", "jjy"),
  london: ring("LON", "London", "0-second mark", "europe"),
  dublin: ring("LON", "London", "0-second mark", "europe"),
  paris: ring("PAR", "Paris", "2-second mark", "europe"),
  berlin: ring("BER", "Berlin", "city mark", "europe"),
  madrid: ring("MAD", "Madrid", "city mark", "europe"),
  rome: ring("ROM", "Rome", "city mark", "europe"),
  amsterdam: ring("AMS", "Amsterdam", "city mark", "europe"),
  zurich: ring("ZRH", "Zurich", "city mark", "europe"),
  stockholm: ring("STO", "Stockholm", "city mark", "europe"),
  athens: ring("ATH", "Athens", "city mark", "europe"),
  "new-york": ring("NYC", "New York", "49-second mark", "wwvb"),
  chicago: ring("CHI", "Chicago", "46-second mark", "wwvb"),
  denver: ring("DEN", "Denver", "44-second mark", "wwvb"),
  "los-angeles": ring("LAX", "Los Angeles", "42-second mark", "wwvb"),
  toronto: ring("YTO", "Toronto", "city mark", "wwvb"),
  vancouver: ring("YVR", "Vancouver", "city mark", "wwvb"),
  "mexico-city": ring("MEX", "Mexico City", "city mark", "wwvb"),
  "sao-paulo": ring("SAO", "São Paulo", "city mark", "wwvb"),
  honolulu: ring("HNL", "Honolulu", "37-second mark", "wwvb"),
  johannesburg: ring("JNB", "Johannesburg", "city mark", "europe"),
  cairo: ring("CAI", "Cairo", "city mark", "europe"),
  utc: ring("LON", "London", "0-second mark", "europe"),
};

const E660_CITIES: Record<string, CityChoice> = {
  singapore: ring("BJS", "Beijing / Hong Kong", "20-second mark", "bpc"),
  "hong-kong": ring("BJS", "Beijing / Hong Kong", "20-second mark", "bpc"),
  beijing: ring("BJS", "Beijing / Hong Kong", "20-second mark", "bpc"),
  taipei: ring("TPE", "Taipei", "city mark", "jjy"),
  tokyo: ring("TYO", "Tokyo", "22-second mark", "jjy"),
  osaka: ring("TYO", "Tokyo", "22-second mark", "jjy"),
  seoul: ring("SEL", "Seoul", "city mark", "jjy"),
  bangkok: ring("BKK", "Bangkok", "city mark", "bpc"),
  "kuala-lumpur": ring("KUL", "Kuala Lumpur", "city mark", "bpc"),
  jakarta: ring("JKT", "Jakarta", "city mark", "bpc"),
  manila: ring("MNL", "Manila", "city mark", "bpc"),
  delhi: ring("DEL", "New Delhi", "city mark", "bpc"),
  dubai: ring("DXB", "Dubai", "city mark", "europe"),
  sydney: ring("SYD", "Sydney", "25-second mark", "jjy"),
  melbourne: ring("MEL", "Melbourne", "city mark", "jjy"),
  auckland: ring("AKL", "Auckland", "city mark", "jjy"),
  london: ring("LON", "London", "0-second mark", "europe"),
  dublin: ring("LON", "London", "0-second mark", "europe"),
  paris: ring("PAR", "Paris", "3-second mark", "europe"),
  berlin: ring("BER", "Berlin", "city mark", "europe"),
  madrid: ring("MAD", "Madrid", "city mark", "europe"),
  rome: ring("ROM", "Rome", "city mark", "europe"),
  amsterdam: ring("AMS", "Amsterdam", "city mark", "europe"),
  zurich: ring("ZRH", "Zurich", "city mark", "europe"),
  stockholm: ring("STO", "Stockholm", "city mark", "europe"),
  athens: ring("ATH", "Athens", "city mark", "europe"),
  "new-york": ring("NYC", "New York", "47-second mark", "wwvb"),
  chicago: ring("CHI", "Chicago", "45-second mark", "wwvb"),
  denver: ring("DEN", "Denver", "43-second mark", "wwvb"),
  "los-angeles": ring("LAX", "Los Angeles", "40-second mark", "wwvb"),
  toronto: ring("YTO", "Toronto", "city mark", "wwvb"),
  vancouver: ring("YVR", "Vancouver", "city mark", "wwvb"),
  "mexico-city": ring("MEX", "Mexico City", "city mark", "wwvb"),
  "sao-paulo": ring("SAO", "São Paulo", "city mark", "wwvb"),
  honolulu: ring("HNL", "Honolulu", "city mark", "wwvb"),
  johannesburg: ring("JNB", "Johannesburg", "city mark", "europe"),
  cairo: ring("CAI", "Cairo", "city mark", "europe"),
  utc: ring("LON", "London", "0-second mark", "europe"),
};

const SKY_CITIES: Record<string, CityChoice> = {
  singapore: sky("SIN", "Singapore", "bpc"),
  "hong-kong": sky("HKG", "Hong Kong", "bpc"),
  beijing: sky("BJS", "Beijing", "bpc"),
  taipei: sky("TPE", "Taipei", "jjy"),
  tokyo: sky("TYO", "Tokyo", "jjy"),
  osaka: sky("TYO", "Tokyo", "jjy"),
  seoul: sky("SEL", "Seoul", "jjy"),
  bangkok: sky("BKK", "Bangkok", "bpc"),
  "kuala-lumpur": sky("KUL", "Kuala Lumpur", "bpc"),
  jakarta: sky("JKT", "Jakarta", "bpc"),
  manila: sky("MNL", "Manila", "bpc"),
  delhi: sky("DEL", "New Delhi", "bpc"),
  dubai: sky("DXB", "Dubai", "europe"),
  sydney: sky("SYD", "Sydney", "jjy"),
  melbourne: sky("MEL", "Melbourne", "jjy"),
  auckland: sky("AKL", "Auckland", "jjy"),
  london: sky("LON", "London", "europe"),
  dublin: sky("DUB", "Dublin", "europe"),
  paris: sky("PAR", "Paris", "europe"),
  berlin: sky("BER", "Berlin", "europe"),
  madrid: sky("MAD", "Madrid", "europe"),
  rome: sky("ROM", "Rome", "europe"),
  amsterdam: sky("AMS", "Amsterdam", "europe"),
  zurich: sky("ZRH", "Zurich", "europe"),
  stockholm: sky("STO", "Stockholm", "europe"),
  athens: sky("ATH", "Athens", "europe"),
  "new-york": sky("NYC", "New York", "wwvb"),
  chicago: sky("CHI", "Chicago", "wwvb"),
  denver: sky("DEN", "Denver", "wwvb"),
  "los-angeles": sky("LAX", "Los Angeles", "wwvb"),
  toronto: sky("YTO", "Toronto", "wwvb"),
  vancouver: sky("YVR", "Vancouver", "wwvb"),
  "mexico-city": sky("MEX", "Mexico City", "wwvb"),
  "sao-paulo": sky("SAO", "São Paulo", "wwvb"),
  honolulu: sky("HNL", "Honolulu", "wwvb"),
  johannesburg: sky("JNB", "Johannesburg", "europe"),
  cairo: sky("CAI", "Cairo", "europe"),
  utc: sky("UTC", "UTC", "europe"),
};

const CASIO_CITIES: Record<string, CityChoice> = {
  singapore: casio("SIN", "Singapore", false, "bpc"),
  "hong-kong": casio("HKG", "Hong Kong", true, "bpc"),
  beijing: casio("BJS", "Beijing", true, "bpc"),
  taipei: casio("TPE", "Taipei", true, "jjy"),
  tokyo: casio("TYO", "Tokyo", true, "jjy"),
  osaka: casio("TYO", "Tokyo", true, "jjy"),
  seoul: casio("SEL", "Seoul", true, "jjy"),
  bangkok: casio("BKK", "Bangkok", true, "bpc"),
  "kuala-lumpur": casio("KUL", "Kuala Lumpur", true, "bpc"),
  jakarta: casio("JKT", "Jakarta", true, "bpc"),
  manila: casio("MNL", "Manila", true, "bpc"),
  delhi: casio("DEL", "New Delhi", true, "bpc"),
  dubai: casio("DXB", "Dubai", true, "europe"),
  sydney: casio("SYD", "Sydney", false, "jjy"),
  melbourne: casio("MEL", "Melbourne", false, "jjy"),
  auckland: casio("AKL", "Auckland", false, "jjy"),
  london: casio("LON", "London", true, "europe"),
  dublin: casio("DUB", "Dublin", true, "europe"),
  paris: casio("PAR", "Paris", true, "europe"),
  berlin: casio("BER", "Berlin", true, "europe"),
  madrid: casio("MAD", "Madrid", true, "europe"),
  rome: casio("ROM", "Rome", true, "europe"),
  amsterdam: casio("AMS", "Amsterdam", true, "europe"),
  zurich: casio("ZRH", "Zurich", true, "europe"),
  stockholm: casio("STO", "Stockholm", true, "europe"),
  athens: casio("ATH", "Athens", true, "europe"),
  "new-york": casio("NYC", "New York", true, "wwvb"),
  chicago: casio("CHI", "Chicago", true, "wwvb"),
  denver: casio("DEN", "Denver", true, "wwvb"),
  "los-angeles": casio("LAX", "Los Angeles", true, "wwvb"),
  toronto: casio("YTO", "Toronto", true, "wwvb"),
  vancouver: casio("YVR", "Vancouver", true, "wwvb"),
  "mexico-city": casio("MEX", "Mexico City", true, "wwvb"),
  "sao-paulo": casio("SAO", "São Paulo", true, "wwvb"),
  honolulu: casio("HNL", "Honolulu", true, "wwvb"),
  johannesburg: casio("JNB", "Johannesburg", true, "europe"),
  cairo: casio("CAI", "Cairo", true, "europe"),
  utc: casio("UTC", "UTC", true, "europe"),
};

const SEIKO_CITIES: Record<string, CityChoice> = {
  singapore: seiko("SIN", "Singapore", "bpc"),
  "hong-kong": seiko("HKG", "Hong Kong", "bpc"),
  beijing: seiko("BJS", "Beijing", "bpc"),
  taipei: seiko("TPE", "Taipei", "jjy"),
  tokyo: seiko("TYO", "Tokyo", "jjy"),
  osaka: seiko("TYO", "Tokyo", "jjy"),
  seoul: seiko("SEL", "Seoul", "jjy"),
  bangkok: seiko("BKK", "Bangkok", "bpc"),
  "kuala-lumpur": seiko("KUL", "Kuala Lumpur", "bpc"),
  jakarta: seiko("JKT", "Jakarta", "bpc"),
  manila: seiko("MNL", "Manila", "bpc"),
  delhi: seiko("DEL", "New Delhi", "bpc"),
  dubai: seiko("DXB", "Dubai", "europe"),
  sydney: seiko("SYD", "Sydney", "jjy"),
  melbourne: seiko("MEL", "Melbourne", "jjy"),
  auckland: seiko("AKL", "Auckland", "jjy"),
  london: seiko("LON", "London", "europe"),
  dublin: seiko("DUB", "Dublin", "europe"),
  paris: seiko("PAR", "Paris", "europe"),
  berlin: seiko("BER", "Berlin", "europe"),
  madrid: seiko("MAD", "Madrid", "europe"),
  rome: seiko("ROM", "Rome", "europe"),
  amsterdam: seiko("AMS", "Amsterdam", "europe"),
  zurich: seiko("ZRH", "Zurich", "europe"),
  stockholm: seiko("STO", "Stockholm", "europe"),
  athens: seiko("ATH", "Athens", "europe"),
  "new-york": seiko("NYC", "New York", "wwvb"),
  chicago: seiko("CHI", "Chicago", "wwvb"),
  denver: seiko("DEN", "Denver", "wwvb"),
  "los-angeles": seiko("LAX", "Los Angeles", "wwvb"),
  toronto: seiko("YTO", "Toronto", "wwvb"),
  vancouver: seiko("YVR", "Vancouver", "wwvb"),
  "mexico-city": seiko("MEX", "Mexico City", "wwvb"),
  "sao-paulo": seiko("SAO", "São Paulo", "wwvb"),
  honolulu: seiko("HNL", "Honolulu", "wwvb"),
  johannesburg: seiko("JNB", "Johannesburg", "europe"),
  cairo: seiko("CAI", "Cairo", "europe"),
  utc: seiko("UTC", "UTC", "europe"),
};

function citizenRingCity(key: string, h145: boolean, place: string | null): CityChoice {
  void h145;
  void key;
  return (place && RING_CITIES[place]) || unmatchedHome(key, key);
}

function e660City(key: string, place: string | null): CityChoice {
  void key;
  return (place && E660_CITIES[place]) || unmatchedHome(key, key);
}

function skyhawkCity(key: string, place: string | null): CityChoice {
  void key;
  return (place && SKY_CITIES[place]) || unmatchedHome(key, key);
}

function tsukiCity(timeZone: string): CityChoice {
  return offsetHome(timeZone, true);
}

function casioOffsetCity(timeZone: string): CityChoice {
  return offsetHome(timeZone, false);
}

function offsetHome(timeZone: string, citizen: boolean): CityChoice {
  const location = LOCATIONS.find((item) => item.timeZone === timeZone);
  const minutes = standardOffsetMinutes(timeZone);
  const code = formatOffsetCode(minutes);
  const label = location?.name ?? timeZone;
  const group = location?.region ?? regionFromZone(timeZone);
  if (minutes % 60 !== 0) {
    return { code, label, hint: "this offset is not available on the watch", group, receives: false };
  }
  return citizen ? tsuki(code, label, group) : offsetCity(code, label, group);
}

function standardOffsetMinutes(timeZone: string, date = new Date()): number {
  const year = date.getUTCFullYear();
  const january = zonedParts(new Date(Date.UTC(year, 0, 15, 12, 0, 0)), timeZone).offsetMin;
  const july = zonedParts(new Date(Date.UTC(year, 6, 15, 12, 0, 0)), timeZone).offsetMin;
  return Math.min(january, july);
}

function formatOffsetCode(minutes: number): string {
  const sign = minutes >= 0 ? "+" : "−";
  const abs = Math.abs(minutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  if (minutes === 0) return "0";
  return mins === 0 ? `${sign}${hours}` : `${sign}${hours}:${String(mins).padStart(2, "0")}`;
}

function casioCity(key: string, timeZone: string, place: string | null): CityChoice {
  void timeZone;
  return (place && CASIO_CITIES[place]) || unmatchedHome(key, key);
}

function seikoCity(key: string, place: string | null): CityChoice {
  void key;
  return (place && SEIKO_CITIES[place]) || unmatchedHome(key, key);
}

function ring(code: string, label: string, hint: string, group: StationGroup): CityChoice {
  return { code, label, hint, group, receives: true };
}
function sky(code: string, label: string, group: StationGroup): CityChoice {
  return { code, label, hint: "shown as the home city", group, receives: true };
}
function tsuki(code: string, label: string, group: StationGroup): CityChoice {
  const position = offsetSecondPosition(code);
  return { code, label, hint: `second hand at position ${position} (${position}-second mark)`, group, receives: true };
}
function offsetCity(code: string, label: string, group: StationGroup): CityChoice {
  return { code, label, hint: `UTC offset ${code} with ±0 at 12 o'clock`, group, receives: true };
}
function offsetSecondPosition(code: string): number {
  const value = Number(code.replace("−", "-").replace("+", ""));
  if (!Number.isFinite(value)) return 0;
  return value >= 0 ? value : 60 + value;
}
function casio(code: string, label: string, receives: boolean, group: StationGroup): CityChoice {
  return {
    code,
    label,
    hint: receives ? "Home City code" : "this city code cannot receive a time signal",
    group,
    receives,
  };
}
function seiko(code: string, label: string, group: StationGroup): CityChoice {
  return { code, label, hint: "time-zone city", group, receives: true };
}

function has(key: string, needles: string[]): boolean {
  return needles.some((needle) => key.includes(needle));
}

function regionFromZone(timeZone: string): StationGroup {
  const known = LOCATIONS.find((location) => location.timeZone === timeZone);
  if (known) return known.region;
  if (timeZone.startsWith("America/") || timeZone === "Pacific/Honolulu") return "wwvb";
  if (timeZone === "Asia/Tokyo" || timeZone === "Asia/Seoul" || timeZone === "Asia/Taipei" || timeZone.startsWith("Australia/")) return "jjy";
  if (timeZone.startsWith("Europe/") || timeZone === "UTC" || timeZone.startsWith("Africa/")) return "europe";
  return "bpc";
}
