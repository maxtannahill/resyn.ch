import { describe, expect, it } from "vitest";
import { frameAt } from "../src/stations";

// Known-good frames derived from the published station layouts, not from the app decoder.
const JJY_20261226_0045 = ["M", "1", "0", "0", "0", "0", "1", "0", "1", "M", "0", "0", "0", "0", "0", "0", "0", "0", "0", "M", "0", "0", "1", "1", "0", "0", "1", "1", "0", "M", "0", "0", "0", "0", "0", "0", "0", "1", "0", "M", "0", "0", "0", "1", "0", "0", "1", "1", "0", "M", "1", "1", "0", "0", "0", "0", "0", "0", "0", "M"];
const WWVB_20261225_1545 = ["M", "1", "0", "0", "0", "0", "1", "0", "1", "M", "0", "0", "0", "1", "0", "0", "1", "0", "1", "M", "0", "0", "1", "1", "0", "0", "1", "0", "1", "M", "1", "0", "0", "1", "0", "0", "1", "0", "1", "M", "0", "0", "0", "0", "0", "0", "0", "1", "0", "M", "0", "1", "1", "0", "0", "0", "0", "0", "0", "M"];
const DCF77_NEXT_1545_CET = ["0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "1", "0", "1", "1", "0", "1", "0", "0", "0", "1", "1", "1", "0", "1", "0", "1", "0", "1", "1", "0", "1", "0", "0", "1", "1", "0", "1", "0", "1", "0", "0", "1", "0", "1", "1", "0", "0", "1", "0", "0", "0", "M"];
const MSF_NEXT_1545_GMT = ["M", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "0", "1", "0", "0", "1", "1", "0", "1", "0", "0", "1", "0", "1", "0", "0", "1", "0", "1", "1", "0", "1", "0", "1", "0", "1", "0", "1", "1", "0", "0", "0", "1", "0", "1", "0", "1", "1", "1", "1", "1", "1", "0"];
const BPC_20261225_2345 = ["M", "0", "0", "2", "3", "2", "3", "1", "1", "1", "3", "1", "2", "1", "3", "0", "1", "2", "2", "0", "M", "1", "0", "2", "3", "2", "3", "1", "1", "1", "2", "1", "2", "1", "3", "0", "1", "2", "2", "0", "M", "2", "0", "2", "3", "2", "3", "1", "1", "1", "2", "1", "2", "1", "3", "0", "1", "2", "2", "0"];

describe("independent station frame vectors", () => {
  it("matches the published JJY layout for 2026-12-26 00:45 JST on both carriers", () => {
    const instant = new Date("2026-12-25T15:45:00Z");
    expect(frameAt("jjy40", instant).frame.symbols).toEqual(JJY_20261226_0045);
    expect(frameAt("jjy60", instant).frame.symbols).toEqual(JJY_20261226_0045);
  });

  it("matches the published WWVB layout for 2026-12-25 15:45 UTC", () => {
    expect(frameAt("wwvb", new Date("2026-12-25T15:45:00Z")).frame.symbols).toEqual(WWVB_20261225_1545);
  });

  it("matches the published DCF77 layout for the minute announcing 15:45 CET", () => {
    expect(frameAt("dcf77", new Date("2026-12-25T14:44:00Z")).frame.symbols).toEqual(DCF77_NEXT_1545_CET);
  });

  it("matches the published MSF layout for the minute announcing 15:45 GMT", () => {
    expect(frameAt("msf", new Date("2026-12-25T15:44:00Z")).frame.symbols).toEqual(MSF_NEXT_1545_GMT);
  });

  it("matches the published BPC layout for 2026-12-25 23:45 CST", () => {
    expect(frameAt("bpc", new Date("2026-12-25T15:45:00Z")).frame.symbols).toEqual(BPC_20261225_2345);
  });
});
