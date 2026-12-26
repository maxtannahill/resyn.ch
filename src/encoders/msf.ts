import type { Frame, Segment, ZonedParts } from "../types";
import { oddParity, putWeighted, readWeighted } from "./bits";

export interface MsfContext {
  summerTimeWarning: boolean;
}

export function encodeMsf(parts: ZonedParts, context: MsfContext): Frame {
  const bitA = new Array<number>(60).fill(0);
  const bitB = new Array<number>(60).fill(0);
  const year = parts.year % 100;

  putWeighted(bitA, [17, 18, 19, 20], Math.floor(year / 10), [8, 4, 2, 1]);
  putWeighted(bitA, [21, 22, 23, 24], year % 10, [8, 4, 2, 1]);
  bitA[25] = Math.floor(parts.month / 10);
  putWeighted(bitA, [26, 27, 28, 29], parts.month % 10, [8, 4, 2, 1]);
  putWeighted(bitA, [30, 31], Math.floor(parts.day / 10), [2, 1]);
  putWeighted(bitA, [32, 33, 34, 35], parts.day % 10, [8, 4, 2, 1]);
  putWeighted(bitA, [36, 37, 38], parts.dow, [4, 2, 1]);
  putWeighted(bitA, [39, 40], Math.floor(parts.hour / 10), [2, 1]);
  putWeighted(bitA, [41, 42, 43, 44], parts.hour % 10, [8, 4, 2, 1]);
  putWeighted(bitA, [45, 46, 47], Math.floor(parts.minute / 10), [4, 2, 1]);
  putWeighted(bitA, [48, 49, 50, 51], parts.minute % 10, [8, 4, 2, 1]);

  const boundary = [0, 1, 1, 1, 1, 1, 1, 0];
  for (let i = 0; i < boundary.length; i++) bitA[52 + i] = boundary[i] ?? 0;

  bitB[53] = context.summerTimeWarning ? 1 : 0;
  bitB[54] = oddParity(bitA.slice(17, 25));
  bitB[55] = oddParity(bitA.slice(25, 36));
  bitB[56] = oddParity(bitA.slice(36, 39));
  bitB[57] = oddParity(bitA.slice(39, 52));
  bitB[58] = parts.isDST ? 1 : 0;

  const symbols = bitA.map((bit, second) => (second === 0 ? "M" : String(bit)));
  const segments: Segment[][] = [];
  for (let second = 0; second < 60; second++) {
    if (second === 0) {
      segments.push([{ ms: 500, level: 0 }, { ms: 500, level: 1 }]);
      continue;
    }
    segments.push([
      { ms: 100, level: 0 },
      { ms: 100, level: bitA[second] === 1 ? 0 : 1 },
      { ms: 100, level: bitB[second] === 1 ? 0 : 1 },
      { ms: 700, level: 1 },
    ]);
  }

  return { symbols, segments };
}

export function decodeMsf(frame: Frame): {
  year: number;
  month: number;
  day: number;
  dow: number;
  hour: number;
  minute: number;
  parityOk: boolean;
  summerTime: boolean;
} {
  const bitA = new Array<number>(60).fill(0);
  const bitB = new Array<number>(60).fill(0);
  for (let second = 1; second < 60; second++) {
    const segments = frame.segments[second] ?? [];
    bitA[second] = segments[1]?.level === 0 ? 1 : 0;
    bitB[second] = segments[2]?.level === 0 ? 1 : 0;
  }
  const year = readWeighted(bitA, [17, 18, 19, 20], [8, 4, 2, 1]) * 10 + readWeighted(bitA, [21, 22, 23, 24], [8, 4, 2, 1]);
  const month = (bitA[25] ?? 0) * 10 + readWeighted(bitA, [26, 27, 28, 29], [8, 4, 2, 1]);
  const day = readWeighted(bitA, [30, 31], [2, 1]) * 10 + readWeighted(bitA, [32, 33, 34, 35], [8, 4, 2, 1]);
  const dow = readWeighted(bitA, [36, 37, 38], [4, 2, 1]);
  const hour = readWeighted(bitA, [39, 40], [2, 1]) * 10 + readWeighted(bitA, [41, 42, 43, 44], [8, 4, 2, 1]);
  const minute = readWeighted(bitA, [45, 46, 47], [4, 2, 1]) * 10 + readWeighted(bitA, [48, 49, 50, 51], [8, 4, 2, 1]);
  const parityOk =
    bitB[54] === oddParity(bitA.slice(17, 25)) &&
    bitB[55] === oddParity(bitA.slice(25, 36)) &&
    bitB[56] === oddParity(bitA.slice(36, 39)) &&
    bitB[57] === oddParity(bitA.slice(39, 52)) &&
    bitA.slice(52, 60).join("") === "01111110";
  return { year, month, day, dow, hour, minute, parityOk, summerTime: bitB[58] === 1 };
}
