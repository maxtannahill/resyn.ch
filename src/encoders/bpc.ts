import type { Frame, Segment, ZonedParts } from "../types";
import { evenParity } from "./bits";

/**
 * BPC time code, Wikipedia / public Shangqiu layout.
 * Each 20-second block starts with a marker (no carrier reduction).
 * Seconds carry two bits; the reduction lasts (value + 1) * 100 ms.
 */
export function encodeBpc(parts: ZonedParts, blockStartSecond: number): Frame {
  const symbols = new Array<string>(60);
  const segments: Segment[][] = [];
  for (let second = 0; second < 60; second++) {
    const pos = second % 20;
    const blockStart = second - pos;
    const value = bpcValue(parts, blockStart, pos);
    symbols[second] = value === "M" ? "M" : String(value);
    segments.push(bpcSegment(value));
  }
  void blockStartSecond;
  return { symbols, segments };
}

export function decodeBpcBlock(symbols: string[], blockStart: number): {
  second: number;
  hour: number;
  minute: number;
  day: number;
  month: number;
  year: number;
  dow: number;
  parityOk: boolean;
} {
  const pair = (pos: number): [number, number] => {
    const symbol = symbols[blockStart + pos];
    if (symbol === "M" || symbol === undefined) return [0, 0];
    const value = Number(symbol);
    return [(value >> 1) & 1, value & 1];
  };

  const bits: number[] = [];
  for (let pos = 1; pos <= 9; pos++) {
    const [hi, lo] = pair(pos);
    bits.push(hi, lo);
  }
  const second = (pair(1)[0] * 40) + (pair(1)[1] * 20);
  const hour12 = pair(3)[0] * 8 + pair(3)[1] * 4 + pair(4)[0] * 2 + pair(4)[1];
  const minute =
    pair(5)[0] * 32 + pair(5)[1] * 16 + pair(6)[0] * 8 + pair(6)[1] * 4 + pair(7)[0] * 2 + pair(7)[1];
  const dow = pair(8)[1] * 4 + pair(9)[0] * 2 + pair(9)[1];
  const pm = pair(10)[0] === 1;
  const p1 = pair(10)[1];
  const day = pair(11)[1] * 16 + pair(12)[0] * 8 + pair(12)[1] * 4 + pair(13)[0] * 2 + pair(13)[1];
  const month = pair(14)[0] * 8 + pair(14)[1] * 4 + pair(15)[0] * 2 + pair(15)[1];
  const year =
    pair(16)[0] * 32 +
    pair(16)[1] * 16 +
    pair(17)[0] * 8 +
    pair(17)[1] * 4 +
    pair(18)[0] * 2 +
    pair(18)[1] +
    pair(19)[0] * 64;
  const dateBits: number[] = [];
  for (let pos = 11; pos <= 18; pos++) {
    const [hi, lo] = pair(pos);
    dateBits.push(hi, lo);
  }
  const parityOk = p1 === evenParity(bits) && pair(19)[1] === evenParity(dateBits);
  return {
    second,
    hour: hour12 + (pm ? 12 : 0),
    minute,
    day,
    month,
    year,
    dow,
    parityOk,
  };
}

function bpcValue(parts: ZonedParts, blockStart: number, pos: number): number | "M" {
  if (pos === 0) return "M";
  const hour12 = parts.hour % 12;
  const pm = parts.hour >= 12 ? 1 : 0;
  const dow = parts.dow === 0 ? 7 : parts.dow;
  const year = parts.year % 100;
  const pairs: Array<[number, number]> = new Array(20);

  pairs[1] = blockStart === 40 ? [1, 0] : blockStart === 20 ? [0, 1] : [0, 0];
  pairs[2] = [0, 0];
  pairs[3] = [bit(hour12, 3), bit(hour12, 2)];
  pairs[4] = [bit(hour12, 1), bit(hour12, 0)];
  pairs[5] = [bit(parts.minute, 5), bit(parts.minute, 4)];
  pairs[6] = [bit(parts.minute, 3), bit(parts.minute, 2)];
  pairs[7] = [bit(parts.minute, 1), bit(parts.minute, 0)];
  pairs[8] = [0, bit(dow, 2)];
  pairs[9] = [bit(dow, 1), bit(dow, 0)];

  const timeBits: number[] = [];
  for (let i = 1; i <= 9; i++) {
    const pair = pairs[i] ?? [0, 0];
    timeBits.push(pair[0], pair[1]);
  }
  pairs[10] = [pm, evenParity(timeBits)];

  pairs[11] = [0, bit(parts.day, 4)];
  pairs[12] = [bit(parts.day, 3), bit(parts.day, 2)];
  pairs[13] = [bit(parts.day, 1), bit(parts.day, 0)];
  pairs[14] = [bit(parts.month, 3), bit(parts.month, 2)];
  pairs[15] = [bit(parts.month, 1), bit(parts.month, 0)];
  pairs[16] = [bit(year, 5), bit(year, 4)];
  pairs[17] = [bit(year, 3), bit(year, 2)];
  pairs[18] = [bit(year, 1), bit(year, 0)];

  const dateBits: number[] = [];
  for (let i = 11; i <= 18; i++) {
    const pair = pairs[i] ?? [0, 0];
    dateBits.push(pair[0], pair[1]);
  }
  pairs[19] = [bit(year, 6), evenParity(dateBits)];

  const pair = pairs[pos] ?? [0, 0];
  return (pair[0] << 1) | pair[1];
}

function bit(value: number, index: number): number {
  return (value >> index) & 1;
}

function bpcSegment(value: number | "M"): Segment[] {
  if (value === "M") return [{ ms: 1000, level: 1 }];
  const reduced = (value + 1) * 100;
  return [{ ms: reduced, level: 0.1 }, { ms: 1000 - reduced, level: 1 }];
}
