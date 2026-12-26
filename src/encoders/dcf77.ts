import type { Frame, Segment, ZonedParts } from "../types";
import { evenParity, lsbBcd } from "./bits";

const REDUCED = 0.15;

export interface Dcf77Context {
  /** Summer-time change announced during the hour before the switch. */
  announceChange: boolean;
}

export function encodeDcf77(parts: ZonedParts, context: Dcf77Context): Frame {
  const bits = new Array<number>(60).fill(0);
  bits[16] = context.announceChange ? 1 : 0;
  bits[17] = parts.isDST ? 1 : 0;
  bits[18] = parts.isDST ? 0 : 1;
  bits[20] = 1;

  const minutes = lsbBcd(parts.minute, 7);
  setBits(bits, 21, minutes);
  bits[28] = evenParity(minutes);

  const hours = lsbBcd(parts.hour, 6);
  setBits(bits, 29, hours);
  bits[35] = evenParity(hours);

  setBits(bits, 36, lsbBcd(parts.day, 6));
  const isoDow = parts.dow === 0 ? 7 : parts.dow;
  setBits(bits, 42, lsbBcd(isoDow, 3));
  setBits(bits, 45, lsbBcd(parts.month, 5));
  setBits(bits, 50, lsbBcd(parts.year % 100, 8));
  bits[58] = evenParity(bits.slice(36, 58));

  const symbols = bits.map((bit, second) => (second === 59 ? "M" : String(bit)));
  return {
    symbols,
    segments: bits.map((bit, second) => dcfSegment(second, bit)),
  };
}

export function decodeDcf77(symbols: string[]): {
  minute: number;
  hour: number;
  day: number;
  dow: number;
  month: number;
  year: number;
  cest: boolean;
  cet: boolean;
  parityOk: boolean;
} {
  const bits = symbols.map((symbol, second) => (second === 59 ? 0 : Number(symbol)));
  const minute = readLsb(bits, 21, 7);
  const hour = readLsb(bits, 29, 6);
  const day = readLsb(bits, 36, 6);
  const dow = readLsb(bits, 42, 3);
  const month = readLsb(bits, 45, 5);
  const year = readLsb(bits, 50, 8);
  const parityOk =
    bits[28] === evenParity(bits.slice(21, 28)) &&
    bits[35] === evenParity(bits.slice(29, 35)) &&
    bits[58] === evenParity(bits.slice(36, 58)) &&
    bits[20] === 1 &&
    symbols[59] === "M";
  return {
    minute,
    hour,
    day,
    dow,
    month,
    year,
    cest: bits[17] === 1,
    cet: bits[18] === 1,
    parityOk,
  };
}

function setBits(target: number[], start: number, bits: number[]): void {
  for (let i = 0; i < bits.length; i++) target[start + i] = bits[i] ?? 0;
}

function readLsb(bits: number[], start: number, width: number): number {
  const slice = bits.slice(start, start + width);
  let value = 0;
  let digit = 0;
  let place = 1;
  for (let i = 0; i < slice.length; i++) {
    digit += (slice[i] ?? 0) << (i % 4);
    if (i % 4 === 3 || i === slice.length - 1) {
      value += digit * place;
      digit = 0;
      place *= 10;
    }
  }
  return value;
}

function dcfSegment(second: number, bit: number): Segment[] {
  if (second === 59) return [{ ms: 1000, level: 1 }];
  const pulse = bit === 1 ? 200 : 100;
  return [{ ms: pulse, level: REDUCED }, { ms: 1000 - pulse, level: 1 }];
}
