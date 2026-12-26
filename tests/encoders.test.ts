import { describe, expect, it } from "vitest";
import { decodeBpcBlock, encodeBpc } from "../src/encoders/bpc";
import { decodeDcf77, encodeDcf77 } from "../src/encoders/dcf77";
import { decodeJjy, encodeJjy } from "../src/encoders/jjy";
import { decodeMsf, encodeMsf } from "../src/encoders/msf";
import { decodeWwvb, encodeWwvb } from "../src/encoders/wwvb";
import { assertFrameLength } from "../src/encoders/bits";
import { dayOfYear, zonedParts } from "../src/time";
import { frameAt } from "../src/stations";

const samples = [
  new Date("2026-01-01T00:00:00Z"),
  new Date("2026-03-08T06:30:00Z"),
  new Date("2026-06-10T08:15:00Z"),
  new Date("2026-12-25T15:45:00Z"),
  new Date("2024-02-29T23:59:00Z"),
  new Date("2026-07-04T12:00:00Z"),
];

describe("JJY", () => {
  it("marks the minute and keeps even parity", () => {
    for (const date of samples) {
      const parts = zonedParts(date, "Asia/Tokyo");
      const frame = encodeJjy(parts);
      assertFrameLength(frame.segments);
      for (const marker of [0, 9, 19, 29, 39, 49, 59]) expect(frame.symbols[marker]).toBe("M");
      const decoded = decodeJjy(frame.symbols);
      expect(decoded).toMatchObject({
        minute: parts.minute,
        hour: parts.hour,
        doy: parts.doy,
        year: parts.year % 100,
        dow: parts.dow,
        parityOk: true,
      });
      expect(frame.segments[0]).toEqual([{ ms: 200, level: 1 }, { ms: 800, level: 0.1 }]);
    }
  });

  it("encodes the published 17:15 example fields", () => {
    const parts = zonedParts(new Date("2016-06-10T08:15:00Z"), "Asia/Tokyo");
    expect(parts.hour).toBe(17);
    expect(parts.minute).toBe(15);
    expect(parts.doy).toBe(162);
    const decoded = decodeJjy(encodeJjy(parts).symbols);
    expect(decoded.hour).toBe(17);
    expect(decoded.minute).toBe(15);
    expect(decoded.doy).toBe(162);
    expect(decoded.dow).toBe(5);
  });
});

describe("WWVB", () => {
  it("encodes UTC time, markers, leap year, and DST bits", () => {
    for (const date of samples) {
      const parts = zonedParts(date, "UTC");
      const frame = encodeWwvb(parts, { dstAtDayStart: false, dstAtDayEnd: true });
      assertFrameLength(frame.segments);
      for (const marker of [0, 9, 19, 29, 39, 49, 59]) expect(frame.symbols[marker]).toBe("M");
      const decoded = decodeWwvb(frame.symbols);
      expect(decoded.minute).toBe(parts.minute);
      expect(decoded.hour).toBe(parts.hour);
      expect(decoded.doy).toBe(parts.doy);
      expect(decoded.year).toBe(parts.year % 100);
      expect(decoded.dstBit57).toBe(1);
      expect(decoded.dstBit58).toBe(0);
      expect(frame.segments[1]?.[0]?.ms).toBe(frame.symbols[1] === "1" ? 500 : 200);
    }
  });
});

describe("DCF77", () => {
  it("uses even parity and a silent second 59", () => {
    for (const date of samples) {
      const parts = zonedParts(date, "Europe/Berlin");
      const frame = encodeDcf77(parts, { announceChange: false });
      assertFrameLength(frame.segments);
      expect(frame.symbols[0]).toBe("0");
      expect(frame.symbols[20]).toBe("1");
      expect(frame.symbols[59]).toBe("M");
      expect(frame.segments[59]).toEqual([{ ms: 1000, level: 1 }]);
      const decoded = decodeDcf77(frame.symbols);
      expect(decoded.parityOk).toBe(true);
      expect(decoded.minute).toBe(parts.minute);
      expect(decoded.hour).toBe(parts.hour);
      expect(decoded.day).toBe(parts.day);
      expect(decoded.month).toBe(parts.month);
      expect(decoded.year).toBe(parts.year % 100);
      expect(decoded.dow).toBe(parts.dow === 0 ? 7 : parts.dow);
    }
  });

  it("announces the following minute", () => {
    const during = new Date("2026-12-25T15:34:10Z");
    const built = frameAt("dcf77", during);
    const decoded = decodeDcf77(built.frame.symbols);
    const next = zonedParts(new Date("2026-12-25T15:35:00Z"), "Europe/Berlin");
    expect(decoded.hour).toBe(next.hour);
    expect(decoded.minute).toBe(next.minute);
  });
});

describe("MSF", () => {
  it("carries odd parity and the minute boundary pattern", () => {
    for (const date of samples) {
      const parts = zonedParts(date, "Europe/London");
      const frame = encodeMsf(parts, { summerTimeWarning: false });
      assertFrameLength(frame.segments);
      expect(frame.symbols[0]).toBe("M");
      expect(frame.segments[0]?.[0]).toEqual({ ms: 500, level: 0 });
      const decoded = decodeMsf(frame);
      expect(decoded.parityOk).toBe(true);
      expect(decoded.year).toBe(parts.year % 100);
      expect(decoded.month).toBe(parts.month);
      expect(decoded.day).toBe(parts.day);
      expect(decoded.hour).toBe(parts.hour);
      expect(decoded.minute).toBe(parts.minute);
      expect(decoded.dow).toBe(parts.dow);
    }
  });
});

describe("BPC", () => {
  it("repeats three 20-second frames with markers and parity", () => {
    for (const date of samples) {
      const parts = zonedParts(date, "Asia/Shanghai");
      const frame = encodeBpc(parts, 0);
      assertFrameLength(frame.segments);
      expect(frame.symbols[0]).toBe("M");
      expect(frame.symbols[20]).toBe("M");
      expect(frame.symbols[40]).toBe("M");
      expect(frame.segments[0]).toEqual([{ ms: 1000, level: 1 }]);
      for (const start of [0, 20, 40]) {
        const decoded = decodeBpcBlock(frame.symbols, start);
        expect(decoded.parityOk).toBe(true);
        expect(decoded.second).toBe(start);
        expect(decoded.hour).toBe(parts.hour);
        expect(decoded.minute).toBe(parts.minute);
        expect(decoded.day).toBe(parts.day);
        expect(decoded.month).toBe(parts.month);
        expect(decoded.year).toBe(parts.year % 100);
        expect(decoded.dow).toBe(parts.dow === 0 ? 7 : parts.dow);
      }
    }
  });
});

describe("DCF77 and MSF summer-time warnings", () => {
  it("keeps DCF77 A1 set through the final minute before spring and autumn changes", () => {
    const springTimes = [
      "2026-03-29T00:00:16Z",
      "2026-03-29T00:59:16Z",
      "2026-03-29T00:59:53Z",
      "2026-03-29T00:59:58Z",
    ];
    for (const iso of springTimes) {
      const frame = frameAt("dcf77", new Date(iso)).frame;
      expect(frame.symbols[16]).toBe("1");
    }
    expect(frameAt("dcf77", new Date("2026-03-29T01:00:16Z")).frame.symbols[16]).toBe("0");

    const autumnTimes = [
      "2026-10-25T00:00:16Z",
      "2026-10-25T00:59:16Z",
      "2026-10-25T00:59:53Z",
      "2026-10-25T00:59:58Z",
    ];
    for (const iso of autumnTimes) {
      expect(frameAt("dcf77", new Date(iso)).frame.symbols[16]).toBe("1");
    }
    expect(frameAt("dcf77", new Date("2026-10-25T01:00:16Z")).frame.symbols[16]).toBe("0");
  });

  it("keeps MSF 53B set through minute 59 of the UK spring and autumn changes", () => {
    const warningOn = (iso: string) => frameAt("msf", new Date(iso)).frame.segments[53]?.[2]?.level === 0;
    for (const iso of [
      "2026-03-28T23:59:16Z",
      "2026-03-29T00:00:16Z",
      "2026-03-29T00:59:16Z",
      "2026-03-29T00:59:53Z",
      "2026-03-29T00:59:58Z",
    ]) {
      expect(warningOn(iso)).toBe(true);
    }
    expect(warningOn("2026-03-28T23:58:16Z")).toBe(false);
    expect(warningOn("2026-03-29T01:00:16Z")).toBe(false);

    for (const iso of [
      "2026-10-24T23:59:16Z",
      "2026-10-25T00:00:16Z",
      "2026-10-25T00:59:16Z",
      "2026-10-25T00:59:53Z",
      "2026-10-25T00:59:58Z",
    ]) {
      expect(warningOn(iso)).toBe(true);
    }
    expect(warningOn("2026-10-24T23:58:16Z")).toBe(false);
    expect(warningOn("2026-10-25T01:00:16Z")).toBe(false);
  });
});

describe("calendar helpers", () => {
  it("counts leap day as day 60", () => {
    expect(dayOfYear(2024, 2, 29)).toBe(60);
    expect(dayOfYear(2026, 1, 1)).toBe(1);
  });
});
