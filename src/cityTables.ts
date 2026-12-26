import { LOCATIONS } from "./locations";
import { STATIONS } from "./stations";
import { zonedParts } from "./time";
import type { StationGroup, StationId } from "./types";
import type { CityChoice, UnsupportedHomeOffset, WatchModel } from "./watches";

export interface SelectableCity {
  code: string;
  label: string;
  hint: string;
  offsetMin: number;
  station: StationId | null;
}

const PREFERRED: Record<string, string[]> = {
  singapore: ["SIN", "BJS/HKG", "HKG", "BJS", "+8"],
  "hong-kong": ["HKG", "BJS/HKG", "BJS", "+8"],
  beijing: ["BJS", "BJS/HKG", "HKG", "+8"],
  taipei: ["TPE", "BJS/HKG", "HKG", "BJS", "+8"],
  tokyo: ["TYO", "+9"],
  osaka: ["TYO", "+9"],
  seoul: ["SEL", "TYO", "+9"],
  bangkok: ["BKK", "+7"],
  "kuala-lumpur": ["KUL", "BJS/HKG", "HKG", "BJS", "SIN", "+8"],
  jakarta: ["JKT", "BKK", "+7"],
  manila: ["MNL", "BJS/HKG", "HKG", "BJS", "SIN", "+8"],
  delhi: ["DEL", "+5.5", "+5"],
  dubai: ["DXB", "+4"],
  sydney: ["SYD", "+10"],
  melbourne: ["MEL", "SYD", "+10"],
  auckland: ["AKL", "WLG", "+12"],
  london: ["LON", "0"],
  dublin: ["DUB", "LON", "0"],
  paris: ["PAR", "+1"],
  berlin: ["BER", "PAR/BER", "PAR", "+1"],
  madrid: ["MAD", "PAR", "+1"],
  rome: ["ROM", "PAR", "+1"],
  amsterdam: ["AMS", "PAR", "+1"],
  zurich: ["ZRH", "PAR", "+1"],
  stockholm: ["STO", "PAR", "+1"],
  athens: ["ATH", "+2"],
  "new-york": ["NYC", "−5", "-5"],
  chicago: ["CHI", "−6", "-6"],
  denver: ["DEN", "−7", "-7"],
  "los-angeles": ["LAX", "−8", "-8"],
  toronto: ["YTO", "YYZ", "NYC", "−5", "-5"],
  vancouver: ["YVR", "LAX", "−8", "-8"],
  "mexico-city": ["MEX", "CHI", "−6", "-6"],
  "sao-paulo": ["SAO", "RIO", "−3", "-3"],
  honolulu: ["HNL", "−10", "-10"],
  johannesburg: ["JNB", "ATH", "CAI", "+2"],
  cairo: ["CAI", "ATH", "+2"],
  utc: ["UTC", "LON", "0"],
};

function city(code: string, label: string, hint: string, offsetMin: number, station: StationId | null): SelectableCity {
  return { code, label, hint, offsetMin, station };
}

function ring(code: string, label: string, second: string, offsetMin: number, station: StationId | null): SelectableCity {
  return city(code, label, second, offsetMin, station);
}

const H800: SelectableCity[] = [
  ring("LON", "London", "0-second mark", 0, "dcf77"),
  ring("PAR", "Paris", "2-second mark", 60, "dcf77"),
  ring("ATH", "Athens", "4-second mark", 120, "dcf77"),
  ring("RUH", "Riyadh", "7-second mark", 180, null),
  ring("DXB", "Dubai", "9-second mark", 240, null),
  ring("KHI", "Karachi", "11-second mark", 300, null),
  ring("DEL", "Delhi", "14-second mark", 330, null),
  ring("DAC", "Dhaka", "16-second mark", 360, null),
  ring("BKK", "Bangkok", "18-second mark", 420, null),
  ring("BJS/HKG", "Beijing / Hong Kong", "21-second mark", 480, "bpc"),
  ring("TYO", "Tokyo", "23-second mark", 540, "jjy40"),
  ring("ADL", "Adelaide", "25-second mark", 570, null),
  ring("SYD", "Sydney", "28-second mark", 600, null),
  ring("NOU", "Noumea", "30-second mark", 660, null),
  ring("AKL", "Auckland", "32-second mark", 720, null),
  ring("MDY", "Midway Islands", "35-second mark", -660, null),
  ring("HNL", "Honolulu", "37-second mark", -600, null),
  ring("ANC", "Anchorage", "39-second mark", -540, "wwvb"),
  ring("LAX", "Los Angeles", "42-second mark", -480, "wwvb"),
  ring("DEN", "Denver", "44-second mark", -420, "wwvb"),
  ring("CHI", "Chicago", "46-second mark", -360, "wwvb"),
  ring("NYC", "New York", "49-second mark", -300, "wwvb"),
  ring("SCL", "Santiago", "51-second mark", -240, null),
  ring("RIO", "Rio de Janeiro", "53-second mark", -180, null),
  ring("FEN", "Fernando de Noronha", "56-second mark", -120, null),
  ring("PDL", "Azores", "58-second mark", -60, null),
];

const H145: SelectableCity[] = [
  ring("LON", "London", "0-second mark", 0, "dcf77"),
  ring("PAR", "Paris", "2-second mark", 60, "dcf77"),
  ring("ATH", "Athens", "4-second mark", 120, "dcf77"),
  ring("MOW", "Moscow", "7-second mark", 180, "dcf77"),
  ring("DXB", "Dubai", "9-second mark", 240, "bpc"),
  ring("KHI", "Karachi", "11-second mark", 300, "bpc"),
  ring("DEL", "Delhi", "14-second mark", 330, "bpc"),
  ring("DAC", "Dhaka", "16-second mark", 360, "bpc"),
  ring("BKK", "Bangkok", "18-second mark", 420, "bpc"),
  ring("HKG", "Hong Kong or Beijing", "21-second mark", 480, "bpc"),
  ring("TYO", "Tokyo", "23-second mark", 540, "jjy40"),
  ring("ADL", "Adelaide", "25-second mark", 570, "jjy40"),
  ring("SYD", "Sydney", "28-second mark", 600, "jjy40"),
  ring("NOU", "Noumea", "30-second mark", 660, "jjy40"),
  ring("AKL", "Auckland", "32-second mark", 720, "jjy40"),
  ring("MDY", "Midway Island", "35-second mark", -660, "wwvb"),
  ring("HNL", "Honolulu", "37-second mark", -600, "wwvb"),
  ring("ANC", "Anchorage", "39-second mark", -540, "wwvb"),
  ring("LAX", "Los Angeles", "42-second mark", -480, "wwvb"),
  ring("DEN", "Denver", "44-second mark", -420, "wwvb"),
  ring("CHI", "Chicago", "46-second mark", -360, "wwvb"),
  ring("NYC", "New York", "49-second mark", -300, "wwvb"),
  ring("SCL", "Santiago", "51-second mark", -240, "wwvb"),
  ring("RIO", "Rio de Janeiro", "53-second mark", -180, "wwvb"),
  ring("FEN", "Fernando de Noronha", "56-second mark", -120, "dcf77"),
  ring("PDL", "Azores", "58-second mark", -60, "dcf77"),
];

const E660: SelectableCity[] = [
  ring("LON", "London", "0-second mark", 0, "dcf77"),
  ring("PAR", "Paris", "3-second mark", 60, "dcf77"),
  ring("ATH", "Athens", "5-second mark", 120, "dcf77"),
  ring("RUH", "Riyadh", "8-second mark", 180, null),
  ring("DXB", "Dubai", "10-second mark", 240, null),
  ring("KHI", "Karachi", "13-second mark", 300, null),
  ring("DAC", "Dhaka", "15-second mark", 360, null),
  ring("BKK", "Bangkok", "17-second mark", 420, null),
  ring("BJS", "Beijing / Hong Kong", "20-second mark", 480, "bpc"),
  ring("TYO", "Tokyo", "22-second mark", 540, "jjy40"),
  ring("SYD", "Sydney", "25-second mark", 600, null),
  ring("NOU", "Noumea", "27-second mark", 660, null),
  ring("AKL", "Auckland", "30-second mark", 720, null),
  ring("MDY", "Midway", "33-second mark", -660, null),
  ring("HNL", "Honolulu", "35-second mark", -600, null),
  ring("ANC", "Anchorage", "38-second mark", -540, "wwvb"),
  ring("LAX", "Los Angeles", "40-second mark", -480, "wwvb"),
  ring("DEN", "Denver", "43-second mark", -420, "wwvb"),
  ring("CHI", "Chicago", "45-second mark", -360, "wwvb"),
  ring("NYC", "New York", "47-second mark", -300, "wwvb"),
  ring("MAO", "Manaus", "50-second mark", -240, null),
  ring("RIO", "Rio de Janeiro", "52-second mark", -180, null),
  ring("FEN", "Fernando de Noronha", "55-second mark", -120, null),
  ring("PDL", "Azores", "57-second mark", -60, null),
];

const U680: SelectableCity[] = [
  city("UTC", "UTC", "shown as the home city", 0, null),
  city("LON", "London", "shown as the home city", 0, "dcf77"),
  city("MAD", "Madrid", "shown as the home city", 60, "dcf77"),
  city("PAR", "Paris", "shown as the home city", 60, "dcf77"),
  city("ROM", "Rome", "shown as the home city", 60, "dcf77"),
  city("BER", "Berlin", "shown as the home city", 60, "dcf77"),
  city("CAI", "Cairo", "shown as the home city", 120, "dcf77"),
  city("ATH", "Athens", "shown as the home city", 120, "dcf77"),
  city("JNB", "Johannesburg", "shown as the home city", 120, "dcf77"),
  city("MOW", "Moscow", "shown as the home city", 180, null),
  city("RUH", "Riyadh", "shown as the home city", 180, "dcf77"),
  city("THR", "Tehran", "shown as the home city", 210, "dcf77"),
  city("DXB", "Dubai", "shown as the home city", 240, "dcf77"),
  city("KBL", "Kabul", "shown as the home city", 270, null),
  city("KHI", "Karachi", "shown as the home city", 300, null),
  city("DEL", "Delhi", "shown as the home city", 330, null),
  city("DAC", "Dhaka", "shown as the home city", 360, null),
  city("RGN", "Yangon", "shown as the home city", 390, null),
  city("BKK", "Bangkok", "shown as the home city", 420, null),
  city("SIN", "Singapore", "shown as the home city", 480, "bpc"),
  city("HKG", "Hong Kong", "shown as the home city", 480, "bpc"),
  city("BJS", "Beijing", "shown as the home city", 480, "bpc"),
  city("TPE", "Taipei", "shown as the home city", 480, "jjy40"),
  city("SEL", "Seoul", "shown as the home city", 540, "jjy40"),
  city("TYO", "Tokyo", "shown as the home city", 540, "jjy40"),
  city("ADL", "Adelaide", "shown as the home city", 570, null),
  city("SYD", "Sydney", "shown as the home city", 600, null),
  city("NOU", "Noumea", "shown as the home city", 660, null),
  city("AKL", "Auckland", "shown as the home city", 720, null),
  city("SUV", "Suva", "shown as the home city", 720, null),
  city("MDY", "Midway", "shown as the home city", -660, null),
  city("HNL", "Honolulu", "shown as the home city", -600, null),
  city("ANC", "Anchorage", "shown as the home city", -540, "wwvb"),
  city("YVR", "Vancouver", "shown as the home city", -480, "wwvb"),
  city("LAX", "Los Angeles", "shown as the home city", -480, "wwvb"),
  city("DEN", "Denver", "shown as the home city", -420, "wwvb"),
  city("MEX", "Mexico City", "shown as the home city", -360, "wwvb"),
  city("CHI", "Chicago", "shown as the home city", -360, "wwvb"),
  city("NYC", "New York", "shown as the home city", -300, "wwvb"),
  city("YMQ", "Montreal", "shown as the home city", -300, "wwvb"),
  city("SCL", "Santiago de Chile", "shown as the home city", -240, null),
  city("RIO", "Rio de Janeiro", "shown as the home city", -180, null),
  city("FEN", "Fernando de Noronha", "shown as the home city", -120, null),
  city("PDL", "Ponta Delgada", "shown as the home city", -60, null),
];

function offsetSlot(hours: number, position: number, station: StationId | null, label: string): SelectableCity {
  const code = hours === 0 ? "0" : hours > 0 ? `+${hours}` : `−${Math.abs(hours)}`;
  return city(code, label, `second hand at position ${position} (${position}-second mark)`, hours * 60, station);
}

const H874: SelectableCity[] = [
  offsetSlot(-11, 49, null, "UTC−11"),
  offsetSlot(-10, 50, null, "UTC−10"),
  offsetSlot(-9, 51, "wwvb", "UTC−9"),
  offsetSlot(-8, 52, "wwvb", "UTC−8"),
  offsetSlot(-7, 53, "wwvb", "UTC−7"),
  offsetSlot(-6, 54, "wwvb", "UTC−6"),
  offsetSlot(-5, 55, "wwvb", "UTC−5"),
  offsetSlot(-4, 56, null, "UTC−4"),
  offsetSlot(-3, 57, null, "UTC−3"),
  offsetSlot(-2, 58, null, "UTC−2"),
  offsetSlot(-1, 59, null, "UTC−1"),
  offsetSlot(0, 0, "dcf77", "UTC+0"),
  offsetSlot(1, 1, "dcf77", "UTC+1"),
  offsetSlot(2, 2, "dcf77", "UTC+2"),
  offsetSlot(3, 3, null, "UTC+3"),
  offsetSlot(4, 4, null, "UTC+4"),
  offsetSlot(5, 5, null, "UTC+5"),
  offsetSlot(6, 6, null, "UTC+6"),
  offsetSlot(7, 7, null, "UTC+7"),
  offsetSlot(8, 8, "bpc", "UTC+8"),
  offsetSlot(9, 9, "jjy40", "UTC+9"),
  offsetSlot(10, 10, null, "UTC+10"),
  offsetSlot(11, 11, null, "UTC+11"),
  offsetSlot(12, 12, null, "UTC+12"),
];

function casioCode(code: string, label: string, offsetMin: number, station: StationId | null): SelectableCity {
  return city(code, label, station ? "Home City code" : "this city code cannot receive a time signal", offsetMin, station);
}

const CASIO_3495_RX = new Set(["LIS", "LON", "MAD", "PAR", "ROM", "BER", "STO", "ATH", "HKG", "BJS", "TPE", "SEL", "TYO", "YVR", "LAX", "YEA", "DEN", "MEX", "CHI", "NYC", "YHZ"]);
const CASIO_3490_RX = new Set(["LIS", "LON", "MAD", "PAR", "ROM", "BER", "STO", "ATH", "MOW", "HKG", "BJS", "TPE", "SEL", "TYO", "HNL", "ANC", "YVR", "LAX", "YEA", "DEN", "MEX", "CHI", "NYC", "YHZ", "YYT"]);
const CASIO_5161_RX = new Set(["LON", "PAR", "ATH", "HKG", "TYO", "HNL", "ANC", "LAX", "DEN", "CHI", "NYC"]);
const CASIO_5174_RX = new Set(["LON", "PAR", "ATH", "HKG", "TYO", "HNL", "ANC", "LAX", "DEN", "CHI", "NYC"]);
const CASIO_5673_RX = new Set(["LON", "PAR", "ATH", "HKG", "TYO", "HNL", "ANC", "LAX", "DEN", "CHI", "NYC"]);
const CASIO_5701_RX = new Set(["LON", "PAR", "ATH", "HKG", "TYO", "LAX", "DEN", "CHI", "NYC", "YHZ"]);
const CASIO_5624_RX = new Set(["LON", "PAR", "ATH", "HKG", "TYO", "LAX", "DEN", "CHI", "NYC", "YHZ"]);
const CASIO_3459_RX = new Set(["LON", "PAR", "ATH", "HKG", "TYO", "LAX", "DEN", "CHI", "NYC"]);

const CASIO_EUROPE_TX: Record<string, StationId> = {
  LIS: "dcf77", LON: "dcf77", MAD: "dcf77", PAR: "dcf77", ROM: "dcf77", BER: "dcf77", STO: "dcf77", ATH: "dcf77", MOW: "dcf77",
};
const CASIO_CHINA_TX: Record<string, StationId> = { HKG: "bpc", BJS: "bpc" };
const CASIO_JAPAN_TX: Record<string, StationId> = { TPE: "jjy40", SEL: "jjy40", TYO: "jjy40" };
const CASIO_US_TX: Record<string, StationId> = {
  HNL: "wwvb", ANC: "wwvb", YVR: "wwvb", LAX: "wwvb", YEA: "wwvb", DEN: "wwvb", MEX: "wwvb", CHI: "wwvb", NYC: "wwvb", YHZ: "wwvb", YYT: "wwvb",
};

function casioTransmitters(...groups: Array<Record<string, StationId>>): Record<string, StationId> {
  return Object.assign({}, ...groups);
}

const CASIO_3490_TX = casioTransmitters(CASIO_EUROPE_TX, CASIO_CHINA_TX, CASIO_JAPAN_TX, CASIO_US_TX);
const CASIO_3495_TX = casioTransmitters(CASIO_EUROPE_TX, CASIO_CHINA_TX, CASIO_JAPAN_TX, CASIO_US_TX);
const CASIO_SHORT_TX = casioTransmitters(
  { LON: "dcf77", PAR: "dcf77", ATH: "dcf77" },
  { HKG: "bpc" },
  { TYO: "jjy40" },
  { HNL: "wwvb", ANC: "wwvb", LAX: "wwvb", DEN: "wwvb", CHI: "wwvb", NYC: "wwvb", YHZ: "wwvb" },
);

function stationForCasio(code: string, receivable: Set<string>, transmitters: Record<string, StationId>): StationId | null {
  if (!receivable.has(code)) return null;
  return transmitters[code] ?? null;
}

const CASIO_WORLD: Array<[string, string, number]> = [
  ["UTC", "UTC", 0], ["LIS", "Lisbon", 0], ["LON", "London", 0], ["MAD", "Madrid", 60], ["PAR", "Paris", 60],
  ["ROM", "Rome", 60], ["BER", "Berlin", 60], ["STO", "Stockholm", 60], ["ATH", "Athens", 120], ["CAI", "Cairo", 120],
  ["JRS", "Jerusalem", 120], ["MOW", "Moscow", 180], ["JED", "Jeddah", 180], ["THR", "Tehran", 210], ["DXB", "Dubai", 240],
  ["KBL", "Kabul", 270], ["KHI", "Karachi", 300], ["DEL", "Delhi", 330], ["KTM", "Kathmandu", 345], ["DAC", "Dhaka", 360],
  ["RGN", "Yangon", 390], ["BKK", "Bangkok", 420], ["SIN", "Singapore", 480], ["HKG", "Hong Kong", 480], ["BJS", "Beijing", 480],
  ["TPE", "Taipei", 480], ["SEL", "Seoul", 540], ["TYO", "Tokyo", 540], ["ADL", "Adelaide", 570], ["GUM", "Guam", 600],
  ["SYD", "Sydney", 600], ["NOU", "Noumea", 660], ["WLG", "Wellington", 720], ["PPG", "Pago Pago", -660], ["HNL", "Honolulu", -600],
  ["ANC", "Anchorage", -540], ["YVR", "Vancouver", -480], ["LAX", "Los Angeles", -480], ["YEA", "Edmonton", -420], ["DEN", "Denver", -420],
  ["MEX", "Mexico City", -360], ["CHI", "Chicago", -360], ["NYC", "New York", -300], ["YHZ", "Halifax", -240], ["YYT", "St. John's", -210],
  ["SCL", "Santiago", -240], ["RIO", "Rio de Janeiro", -180], ["FEN", "Fernando de Noronha", -120], ["RAI", "Praia", -60],
];

function casioTable(receivable: Set<string>, transmitters: Record<string, StationId>, codes?: string[]): SelectableCity[] {
  return CASIO_WORLD
    .filter(([code]) => !codes || codes.includes(code))
    .map(([code, label, offset]) => casioCode(code, label, offset, stationForCasio(code, receivable, transmitters)));
}

const CASIO_5161_CODES = ["PPG", "HNL", "ANC", "LAX", "DEN", "CHI", "NYC", "SCL", "RIO", "RAI", "UTC", "LON", "PAR", "ATH", "JED", "THR", "DXB", "KBL", "KHI", "DEL", "KTM", "DAC", "RGN", "BKK", "HKG", "TYO", "ADL", "SYD", "NOU", "WLG"];
const CASIO_5174_CODES = ["PPG", "HNL", "ANC", "LAX", "DEN", "CHI", "NYC", "SCL", "RIO", "FEN", "RAI", "UTC", "LON", "PAR", "ATH", "JED", "THR", "DXB", "KBL", "KHI", "DEL", "DAC", "RGN", "BKK", "HKG", "TYO", "ADL", "SYD", "NOU", "WLG"];
const CASIO_5701_CODES = ["UTC", "LON", "PAR", "ATH", "JED", "DXB", "DEL", "DAC", "BKK", "HKG", "TYO", "SYD", "NOU", "WLG", "TBU", "CXI", "BAR", "PPG", "HNL", "ANC", "LAX", "DEN", "CHI", "NYC", "YHZ", "RIO", "FEN", "RAI"];
const CASIO_5673_CODES = ["UTC", "LON", "PAR", "ATH", "JED", "THR", "DXB", "KBL", "KHI", "DEL", "KTM", "DAC", "RGN", "BKK", "HKG", "TYO", "ADL", "SYD", "NOU", "WLG", "PPG", "HNL", "ANC", "LAX", "DEN", "CHI", "NYC", "YHZ", "RIO"];

function offsetTable(rows: Array<[number, number, string, StationId | null]>): SelectableCity[] {
  return rows.map(([hours, position, label, station]) => offsetSlot(hours, position, station, label));
}

const CASIO_5596 = offsetTable([
  [0, 0, "London, Dublin", "msf"], [1, 1, "Paris, Rome", "dcf77"], [2, 2, "Athens, Cairo", "dcf77"],
  [3, 3, "Jeddah, Moscow", null], [4, 4, "Dubai", null], [5, 5, "Karachi", null], [6, 6, "Dhaka", null],
  [7, 7, "Bangkok, Jakarta", null], [8, 8, "Hong Kong, Singapore", "bpc"], [9, 9, "Tokyo, Seoul", "jjy40"],
  [10, 10, "Sydney, Guam", null], [11, 11, "Noumea", null], [12, 12, "Wellington", null], [13, 13, "Nuku'alofa", null],
  [14, 14, "Kiritimati", null], [-12, 48, "Baker Island", null], [-11, 49, "Pago Pago", null], [-10, 50, "Honolulu", null],
  [-9, 51, "Anchorage", null], [-8, 52, "Los Angeles, Vancouver", "wwvb"], [-7, 53, "Denver, Edmonton", "wwvb"],
  [-6, 54, "Chicago, Mexico City", "wwvb"], [-5, 55, "New York, Montreal", "wwvb"], [-4, 56, "Halifax, Caracas", "wwvb"],
  [-3, 57, "Rio de Janeiro", null], [-2, 58, "Fernando de Noronha", null], [-1, 59, "Praia", null],
]);

const CASIO_5672 = offsetTable([
  [0, 0, "London, Dublin", "msf"], [1, 1, "Paris, Rome", "dcf77"], [2, 2, "Athens, Cairo", "dcf77"],
  [3, 3, "Jeddah, Moscow", null], [4, 4, "Dubai", null], [5, 5, "Karachi", null], [6, 6, "Dhaka", null],
  [7, 7, "Bangkok, Jakarta", null], [8, 8, "Hong Kong, Singapore", "bpc"], [9, 9, "Tokyo, Seoul", "jjy40"],
  [10, 10, "Sydney, Guam", null], [11, 11, "Noumea", null], [12, 12, "Wellington", null],
  [-10, 50, "Honolulu", null], [-9, 51, "Anchorage", null], [-8, 52, "Los Angeles, Vancouver", "wwvb"],
  [-7, 53, "Denver", "wwvb"], [-6, 54, "Chicago, Mexico City", "wwvb"], [-5, 55, "New York", "wwvb"],
  [-4, 56, "Halifax", "wwvb"], [-3, 57, "Rio de Janeiro", null],
]);

const CASIO_5623 = CASIO_5596;

const SEIKO_8B63: SelectableCity[] = [
  ring("LON", "London", "0-second mark", 0, "msf"),
  ring("PAR/BER", "Paris / Berlin", "3-second mark", 60, "dcf77"),
  ring("CAI", "Cairo", "6-second mark", 120, "dcf77"),
  ring("JED", "Jeddah", "8-second mark", 180, "dcf77"),
  ring("DXB", "Dubai", "11-second mark", 240, null),
  ring("KHI", "Karachi", "13-second mark", 300, null),
  ring("DAC", "Dhaka", "15-second mark", 360, null),
  ring("BKK", "Bangkok", "18-second mark", 420, null),
  ring("BJS/HKG", "Beijing / Hong Kong", "21-second mark", 480, "bpc"),
  ring("TYO", "Tokyo", "23-second mark", 540, "jjy40"),
  ring("SYD", "Sydney", "25-second mark", 600, null),
  ring("NOU", "Noumea", "28-second mark", 660, null),
  ring("WLG", "Wellington", "30-second mark", 720, null),
  ring("TBU", "Nuku'alofa", "32-second mark", 780, null),
  ring("MDY", "Midway Islands", "34-second mark", -660, null),
  ring("HNL", "Honolulu", "36-second mark", -600, null),
  ring("ANC", "Anchorage", "38-second mark", -540, null),
  ring("LAX", "Los Angeles", "41-second mark", -480, "wwvb"),
  ring("DEN", "Denver", "43-second mark", -420, "wwvb"),
  ring("CHI", "Chicago", "45-second mark", -360, "wwvb"),
  ring("NYC", "New York", "48-second mark", -300, "wwvb"),
  ring("SDQ", "Santo Domingo", "50-second mark", -240, null),
  ring("RIO", "Rio de Janeiro", "53-second mark", -180, null),
  ring("FEN", "Fernando de Noronha", "55-second mark", -120, null),
  ring("PDL", "Azores", "57-second mark", -60, null),
];

const SEIKO_8B92: SelectableCity[] = [
  ring("LON", "London", "0-second mark", 0, "dcf77"),
  ring("PAR/BER", "Paris / Berlin", "3-second mark", 60, "dcf77"),
  ring("CAI", "Cairo", "6-second mark", 120, null),
  ring("JED", "Jeddah", "8-second mark", 180, null),
  ring("DXB", "Dubai", "11-second mark", 240, null),
  ring("KHI", "Karachi", "13-second mark", 300, null),
  ring("DAC", "Dhaka", "15-second mark", 360, null),
  ring("BKK", "Bangkok", "18-second mark", 420, null),
  ring("BJS/HKG", "Beijing / Hong Kong", "21-second mark", 480, "bpc"),
  ring("TYO", "Tokyo", "23-second mark", 540, "jjy40"),
  ring("SYD", "Sydney", "25-second mark", 600, null),
  ring("NOU", "Noumea", "28-second mark", 660, null),
  ring("WLG", "Wellington", "30-second mark", 720, null),
  ring("TBU", "Nuku'alofa", "32-second mark", 780, null),
  ring("MDY", "Midway Islands", "34-second mark", -660, null),
  ring("HNL", "Honolulu", "36-second mark", -600, null),
  ring("ANC", "Anchorage", "38-second mark", -540, null),
  ring("LAX", "Los Angeles", "41-second mark", -480, "wwvb"),
  ring("DEN", "Denver", "43-second mark", -420, "wwvb"),
  ring("CHI", "Chicago", "45-second mark", -360, "wwvb"),
  ring("NYC", "New York", "48-second mark", -300, "wwvb"),
  ring("SDQ", "Santo Domingo", "50-second mark", -240, null),
  ring("RIO", "Rio de Janeiro", "53-second mark", -180, null),
  ring("FEN", "Fernando de Noronha", "55-second mark", -120, null),
  ring("PDL", "Azores", "57-second mark", -60, null),
];

const SEIKO_7B26: SelectableCity[] = [
  ring("NYC", "New York", "48-second mark", -300, "wwvb"),
  ring("CCS", "Caracas", "50-second mark", -240, "wwvb"),
  ring("RIO", "Rio de Janeiro", "53-second mark", -180, null),
  ring("RIO-2", "Rio de Janeiro", "55-second mark", -120, null),
  ring("PDL", "Azores", "58-second mark", -60, null),
  ring("LON", "UTC / London", "0-second mark", 0, "dcf77"),
  ring("PAR/BER", "Paris / Berlin", "3-second mark", 60, "dcf77"),
  ring("CAI", "Cairo", "5-second mark", 120, "dcf77"),
  ring("MOW", "Moscow", "8-second mark", 180, null),
  ring("DXB", "Dubai", "10-second mark", 240, null),
  ring("KHI", "Karachi", "13-second mark", 300, null),
  ring("DAC", "Dhaka", "15-second mark", 360, null),
  ring("BKK", "Bangkok", "18-second mark", 420, null),
  ring("HKG", "Hong Kong", "20-second mark", 480, "jjy40"),
  ring("TYO", "Tokyo", "23-second mark", 540, "jjy40"),
  ring("SYD", "Sydney", "25-second mark", 600, "jjy40"),
  ring("NOU", "Noumea", "28-second mark", 660, null),
  ring("WLG", "Wellington", "30-second mark", 720, null),
  ring("MDY", "Midway Islands", "33-second mark", -660, null),
  ring("HNL", "Honolulu", "35-second mark", -600, null),
  ring("ANC", "Anchorage", "38-second mark", -540, null),
  ring("LAX", "Los Angeles", "40-second mark", -480, "wwvb"),
  ring("DEN", "Denver", "43-second mark", -420, "wwvb"),
  ring("CHI", "Chicago", "45-second mark", -360, "wwvb"),
];

const GENERIC: SelectableCity[] = [
  city("TYO", "Tokyo", "Japan time signal", 540, "jjy40"),
  city("HKG", "Hong Kong", "China time signal", 480, "bpc"),
  city("NYC", "New York", "US time signal", -300, "wwvb"),
  city("LON", "London", "European time signal", 0, "dcf77"),
];

const JUNGHANS: SelectableCity[] = [
  city("EUR", "Europe", "Autoscan, no city code", 60, "dcf77"),
  city("JST", "Japan", "Autoscan, no city code", 540, "jjy40"),
  city("USA", "United States", "Autoscan, no city code", -300, "wwvb"),
];

export function selectableCities(watch: WatchModel): SelectableCity[] {
  if (watch.family === "generic") return GENERIC;
  if (watch.family === "junghans-mega") return JUNGHANS;
  if (watch.family === "citizen-h800") return H800;
  if (watch.family === "citizen-h145") return H145;
  if (watch.family === "citizen-e660") return E660;
  if (watch.family === "citizen-u680") return U680;
  if (watch.family === "citizen-h874") return H874;
  if (watch.family === "casio-oceanus-t200") return CASIO_5596;
  if (watch.family === "casio-mtg") return CASIO_5672;
  if (watch.family === "casio-frogman") return CASIO_5623;
  if (watch.family === "casio-oceanus-s7000") return casioTable(CASIO_5701_RX, CASIO_SHORT_TX, CASIO_5701_CODES);
  if (watch.family === "casio-oceanus-p2000") return casioTable(CASIO_5624_RX, CASIO_SHORT_TX, CASIO_5701_CODES);
  if (watch.family === "casio-square") return casioTable(CASIO_3495_RX, CASIO_3495_TX);
  if (watch.family === "casio-gmw") return casioTable(CASIO_3459_RX, CASIO_SHORT_TX);
  if (watch.family === "casio-prw-35") return casioTable(CASIO_3490_RX, CASIO_3490_TX);
  if (watch.family === "casio-prw-61") return casioTable(CASIO_5673_RX, CASIO_SHORT_TX, CASIO_5673_CODES);
  if (watch.family === "casio-wva-m630") return casioTable(CASIO_5161_RX, CASIO_SHORT_TX, CASIO_5161_CODES);
  if (watch.family === "casio-lineage" || watch.family === "casio-wvq-m410") return casioTable(CASIO_5174_RX, CASIO_SHORT_TX, CASIO_5174_CODES);
  if (watch.calibre === "8B92") return SEIKO_8B92;
  if (watch.calibre === "7B26") return SEIKO_7B26;
  if (watch.family === "seiko") return SEIKO_8B63;
  return H800;
}

export function standardOffsetMinutes(timeZone: string, date = new Date()): number {
  const year = date.getUTCFullYear();
  const january = zonedParts(new Date(Date.UTC(year, 0, 15, 12, 0, 0)), timeZone).offsetMin;
  const july = zonedParts(new Date(Date.UTC(year, 6, 15, 12, 0, 0)), timeZone).offsetMin;
  return Math.min(january, july);
}

export function cityChoice(entry: SelectableCity): CityChoice {
  const group = entry.station ? STATIONS[entry.station].group : groupForOffset(entry.offsetMin);
  return {
    code: entry.code,
    label: entry.label,
    hint: entry.hint,
    group,
    receives: entry.station !== null,
  };
}

export function officialHomeCity(watch: WatchModel, timeZone: string, locationName: string, date = new Date()): CityChoice {
  const table = selectableCities(watch);
  if (watch.family === "generic") {
    const place = resolveLocation(timeZone, locationName);
    const region = place?.region ?? "europe";
    const home = officialListenCity(watch, region);
    const offset = standardOffsetMinutes(timeZone, date);
    if (home.receives && selectableCities(watch).some((entry) => entry.code === home.code && entry.offsetMin === offset && entry.station)) {
      return home;
    }
    return {
      code: "HOME",
      label: locationName || place?.name || timeZone,
      hint: "your home city",
      group: region,
      receives: false,
    };
  }
  if (watch.family === "junghans-mega") {
    const group = LOCATIONS.find((location) => location.timeZone === timeZone)?.region ?? "europe";
    const offset = standardOffsetMinutes(timeZone, date);
    void offset;
    return group === "bpc"
      ? { code: "JST", label: "Japan", hint: "Autoscan, no city code", group: "jjy" as const, receives: false }
      : cityChoice(table.find((entry) => entry.station && STATIONS[entry.station].group === group) ?? table[0]!);
  }
  const location = resolveLocation(timeZone, locationName);
  const offset = standardOffsetMinutes(timeZone, date);
  const preferred = location ? PREFERRED[location.id] ?? [] : [];
  const exact = preferred
    .map((code) => table.find((entry) => entry.code === code && entry.offsetMin === offset))
    .find((entry) => entry);
  if (exact) return cityChoice(exact);
  const sameOffset = table.filter((entry) => entry.offsetMin === offset);
  if (sameOffset.length > 0) {
    const receiving = sameOffset.find((entry) => entry.station && watch.stations.includes(entry.station));
    return cityChoice(receiving ?? sameOffset[0]!);
  }
  const nearest = [...table].sort((a, b) => Math.abs(a.offsetMin - offset) - Math.abs(b.offsetMin - offset) || a.offsetMin - b.offsetMin || a.code.localeCompare(b.code))[0]!;
  return withUnsupportedOffset({ ...cityChoice(nearest), receives: false }, table, offset);
}

function withUnsupportedOffset(choice: CityChoice, table: SelectableCity[], targetOffsetMinutes: number): CityChoice {
  if (table.some((entry) => entry.offsetMin === targetOffsetMinutes)) return choice;
  const cityOffsetMinutes = table.find((entry) => entry.code === choice.code)?.offsetMin ?? targetOffsetMinutes;
  const unsupportedHomeOffset: UnsupportedHomeOffset = {
    targetOffsetMinutes,
    cityOffsetMinutes,
    deltaMinutes: targetOffsetMinutes - cityOffsetMinutes,
  };
  return { ...choice, receives: false, unsupportedHomeOffset };
}

export function officialListenCity(watch: WatchModel, group: StationGroup): CityChoice {
  const table = selectableCities(watch);
  const preferred = group === "jjy" ? ["TYO", "+9", "JST"] : group === "bpc" ? ["BJS/HKG", "HKG", "BJS", "+8"] : group === "wwvb" ? ["NYC", "−5", "-5", "USA"] : ["LON", "0", "EUR"];
  const receiving = preferred
    .map((code) => table.find((entry) => entry.code === code && entry.station && STATIONS[entry.station].group === group && watch.stations.includes(entry.station)))
    .find((entry) => entry)
    ?? table.find((entry) => entry.station && STATIONS[entry.station].group === group && watch.stations.includes(entry.station));
  if (receiving) return cityChoice(receiving);
  const fallback = table.find((entry) => entry.station && watch.stations.includes(entry.station)) ?? table[0]!;
  return cityChoice(fallback);
}

export function cityOffsetMinutes(watch: WatchModel, code: string): number | null {
  return selectableCities(watch).find((entry) => entry.code === code)?.offsetMin ?? null;
}

function resolveLocation(timeZone: string, locationName: string) {
  const name = locationName.trim().toLowerCase();
  return LOCATIONS.find((location) => location.name.toLowerCase() === name || location.id === name)
    ?? LOCATIONS.find((location) => location.timeZone === timeZone)
    ?? null;
}

function groupForOffset(offsetMin: number): StationGroup {
  if (offsetMin <= -240 && offsetMin >= -600) return "wwvb";
  if (offsetMin === 540 || offsetMin === 600 || offsetMin === 570) return "jjy";
  if (offsetMin >= 0 && offsetMin <= 180) return "europe";
  return "bpc";
}
