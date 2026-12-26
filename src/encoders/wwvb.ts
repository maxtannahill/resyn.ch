import type { Frame, Segment, ZonedParts } from "../types";
import { isLeapYear } from "../time";
import { putWeighted, readWeighted } from "./bits";

const MARKERS = new Set([0, 9, 19, 29, 39, 49, 59]);
const REDUCED = 0.14;

export interface WwvbContext {
  /** DST in effect at 00:00 UTC on this UTC day. */
  dstAtDayStart: boolean;
  /** DST in effect at 24:00 UTC, the end of this UTC day. */
  dstAtDayEnd: boolean;
}

export function encodeWwvb(parts: ZonedParts, context: WwvbContext): Frame {
  const symbols: Array<number | string> = new Array(60).fill(0);
  for (const marker of MARKERS) symbols[marker] = "M";

  putWeighted(symbols, [1, 2, 3], Math.floor(parts.minute / 10), [4, 2, 1]);
  putWeighted(symbols, [5, 6, 7, 8], parts.minute % 10, [8, 4, 2, 1]);
  putWeighted(symbols, [12, 13], Math.floor(parts.hour / 10), [2, 1]);
  putWeighted(symbols, [15, 16, 17, 18], parts.hour % 10, [8, 4, 2, 1]);
  putWeighted(symbols, [22, 23], Math.floor(parts.doy / 100), [2, 1]);
  putWeighted(symbols, [25, 26, 27, 28], Math.floor((parts.doy % 100) / 10), [8, 4, 2, 1]);
  putWeighted(symbols, [30, 31, 32, 33], parts.doy % 10, [8, 4, 2, 1]);

  // DUT1 = 0.0 s, encoded with a positive sign and a zero magnitude.
  symbols[36] = 1;
  symbols[37] = 0;
  symbols[38] = 1;

  const year = parts.year % 100;
  putWeighted(symbols, [45, 46, 47, 48], Math.floor(year / 10), [8, 4, 2, 1]);
  putWeighted(symbols, [50, 51, 52, 53], year % 10, [8, 4, 2, 1]);
  symbols[55] = isLeapYear(parts.year) ? 1 : 0;
  symbols[56] = 0;
  symbols[57] = context.dstAtDayEnd ? 1 : 0;
  symbols[58] = context.dstAtDayStart ? 1 : 0;

  return {
    symbols: symbols.map(String),
    segments: symbols.map(wwvbSegment),
  };
}

export function decodeWwvb(symbols: string[]): {
  minute: number;
  hour: number;
  doy: number;
  year: number;
  leapYear: boolean;
  dstBit57: number;
  dstBit58: number;
} {
  const cells = symbols.map((symbol) => (symbol === "M" ? "M" : Number(symbol)));
  const minute = readWeighted(cells, [1, 2, 3], [4, 2, 1]) * 10 + readWeighted(cells, [5, 6, 7, 8], [8, 4, 2, 1]);
  const hour = readWeighted(cells, [12, 13], [2, 1]) * 10 + readWeighted(cells, [15, 16, 17, 18], [8, 4, 2, 1]);
  const doy =
    readWeighted(cells, [22, 23], [2, 1]) * 100 +
    readWeighted(cells, [25, 26, 27, 28], [8, 4, 2, 1]) * 10 +
    readWeighted(cells, [30, 31, 32, 33], [8, 4, 2, 1]);
  const year = readWeighted(cells, [45, 46, 47, 48], [8, 4, 2, 1]) * 10 + readWeighted(cells, [50, 51, 52, 53], [8, 4, 2, 1]);
  return {
    minute,
    hour,
    doy,
    year,
    leapYear: cells[55] === 1,
    dstBit57: Number(cells[57]),
    dstBit58: Number(cells[58]),
  };
}

function wwvbSegment(symbol: number | string): Segment[] {
  if (symbol === "M") return [{ ms: 800, level: REDUCED }, { ms: 200, level: 1 }];
  if (symbol === 1) return [{ ms: 500, level: REDUCED }, { ms: 500, level: 1 }];
  return [{ ms: 200, level: REDUCED }, { ms: 800, level: 1 }];
}
