import type { Segment } from "../types";

export function weightedBits(value: number, weights: number[]): number[] {
  const out = new Array<number>(weights.length).fill(0);
  let rest = value;
  for (let i = 0; i < weights.length; i++) {
    const weight = weights[i] ?? 0;
    if (weight <= rest) {
      out[i] = 1;
      rest -= weight;
    }
  }
  return out;
}

export function putWeighted(target: Array<number | string>, indexes: number[], value: number, weights: number[]): void {
  const bits = weightedBits(value, weights);
  for (let i = 0; i < indexes.length; i++) {
    const index = indexes[i];
    if (index === undefined) continue;
    target[index] = bits[i] ?? 0;
  }
}

export function evenParity(bits: number[]): number {
  return bits.reduce((sum, bit) => sum + bit, 0) & 1;
}

export function oddParity(bits: number[]): number {
  return evenParity(bits) === 1 ? 0 : 1;
}

export function parityOf(symbols: Array<number | string>, indexes: number[]): number {
  let count = 0;
  for (const index of indexes) {
    if (symbols[index] === 1) count++;
  }
  return count & 1;
}

/** DCF77 stores each decimal digit least-significant bit first. */
export function lsbBcd(value: number, width: number): number[] {
  const bits: number[] = [];
  let rest = value;
  do {
    const digit = rest % 10;
    for (let i = 0; i < 4; i++) bits.push((digit >> i) & 1);
    rest = Math.floor(rest / 10);
  } while (rest > 0);
  while (bits.length < width) bits.push(0);
  return bits.slice(0, width);
}

export function readWeighted(symbols: Array<number | string>, indexes: number[], weights: number[]): number {
  let total = 0;
  for (let i = 0; i < indexes.length; i++) {
    if (symbols[indexes[i] ?? -1] === 1) total += weights[i] ?? 0;
  }
  return total;
}

export function assertFrameLength(segments: Segment[][]): void {
  if (segments.length !== 60) {
    throw new Error(`Expected 60 seconds, got ${segments.length}`);
  }
  for (const second of segments) {
    const total = second.reduce((sum, part) => sum + part.ms, 0);
    if (total !== 1000) throw new Error(`Second envelope sums to ${total} ms`);
  }
}
