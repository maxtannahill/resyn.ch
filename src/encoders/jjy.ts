import type { Frame, Segment, ZonedParts } from "../types";
import { parityOf, putWeighted, readWeighted } from "./bits";

const MARKERS = new Set([0, 9, 19, 29, 39, 49, 59]);

export function encodeJjy(parts: ZonedParts): Frame {
  const symbols: Array<number | string> = new Array(60).fill(0);
  for (const marker of MARKERS) symbols[marker] = "M";

  putWeighted(symbols, [1, 2, 3], Math.floor(parts.minute / 10), [4, 2, 1]);
  putWeighted(symbols, [5, 6, 7, 8], parts.minute % 10, [8, 4, 2, 1]);
  putWeighted(symbols, [12, 13], Math.floor(parts.hour / 10), [2, 1]);
  putWeighted(symbols, [15, 16, 17, 18], parts.hour % 10, [8, 4, 2, 1]);
  putWeighted(symbols, [22, 23], Math.floor(parts.doy / 100), [2, 1]);
  putWeighted(symbols, [25, 26, 27, 28], Math.floor((parts.doy % 100) / 10), [8, 4, 2, 1]);
  putWeighted(symbols, [30, 31, 32, 33], parts.doy % 10, [8, 4, 2, 1]);

  symbols[36] = parityOf(symbols, [12, 13, 15, 16, 17, 18]);
  symbols[37] = parityOf(symbols, [1, 2, 3, 5, 6, 7, 8]);

  const year = parts.year % 100;
  putWeighted(symbols, [41, 42, 43, 44], Math.floor(year / 10), [8, 4, 2, 1]);
  putWeighted(symbols, [45, 46, 47, 48], year % 10, [8, 4, 2, 1]);
  putWeighted(symbols, [50, 51, 52], parts.dow, [4, 2, 1]);

  return {
    symbols: symbols.map(String),
    segments: symbols.map(jjySegment),
  };
}

export function decodeJjy(symbols: string[]): {
  minute: number;
  hour: number;
  doy: number;
  year: number;
  dow: number;
  parityOk: boolean;
} {
  const cells = symbols.map((symbol) => (symbol === "M" ? "M" : Number(symbol)));
  const minute = readWeighted(cells, [1, 2, 3], [4, 2, 1]) * 10 + readWeighted(cells, [5, 6, 7, 8], [8, 4, 2, 1]);
  const hour = readWeighted(cells, [12, 13], [2, 1]) * 10 + readWeighted(cells, [15, 16, 17, 18], [8, 4, 2, 1]);
  const doy =
    readWeighted(cells, [22, 23], [2, 1]) * 100 +
    readWeighted(cells, [25, 26, 27, 28], [8, 4, 2, 1]) * 10 +
    readWeighted(cells, [30, 31, 32, 33], [8, 4, 2, 1]);
  const year = readWeighted(cells, [41, 42, 43, 44], [8, 4, 2, 1]) * 10 + readWeighted(cells, [45, 46, 47, 48], [8, 4, 2, 1]);
  const dow = readWeighted(cells, [50, 51, 52], [4, 2, 1]);
  const parityOk =
    cells[36] === parityOf(cells, [12, 13, 15, 16, 17, 18]) &&
    cells[37] === parityOf(cells, [1, 2, 3, 5, 6, 7, 8]);
  return { minute, hour, doy, year, dow, parityOk };
}

function jjySegment(symbol: number | string): Segment[] {
  if (symbol === "M") return [{ ms: 200, level: 1 }, { ms: 800, level: 0.1 }];
  if (symbol === 1) return [{ ms: 500, level: 1 }, { ms: 500, level: 0.1 }];
  return [{ ms: 800, level: 1 }, { ms: 200, level: 0.1 }];
}
