import { describe, expect, it } from "vitest";
import { adjustedReference, frameBars, monitorSecond, renderSignalMonitor, transmissionFrame } from "../src/signalMonitor";
import { frameAt } from "../src/stations";

describe("minute frame bars", () => {
  it("builds 60 bars from the real JJY encoder with taller markers", () => {
    const date = new Date("2026-12-25T10:05:24Z");
    const bars = frameBars("jjy40", date);
    const frame = frameAt("jjy40", date).frame;
    expect(bars).toHaveLength(60);
    expect(frame.symbols).toHaveLength(60);
    const marker = bars.find((bar) => bar.symbol === "M");
    const one = bars.find((bar) => bar.symbol === "1");
    const zero = bars.find((bar) => bar.symbol === "0");
    expect(marker?.height).toBe(1);
    expect(one?.height).toBeGreaterThan(zero?.height ?? 0);
    expect(marker?.height).toBeGreaterThan(one?.height ?? 0);
  });

  it("uses BPC pulse lengths for four data levels", () => {
    const bars = frameBars("bpc", new Date("2026-12-25T10:05:24Z"));
    const heights = new Set(bars.filter((bar) => !bar.marker).map((bar) => bar.height));
    expect(heights.size).toBeGreaterThanOrEqual(3);
    expect(bars.filter((bar) => bar.marker).every((bar) => bar.height === 1)).toBe(true);
  });

  it("renders a 60-bar minute frame with the live station counter", () => {
    const date = new Date("2026-12-25T10:05:24Z");
    const html = renderSignalMonitor("msf", date, false);
    expect(html).toContain("MINUTE FRAME");
    expect(html).toContain(`MSF · ${date.getSeconds()}/60s`);
    expect(html.match(/frame-bar/g)?.length).toBe(60);
    expect(html).toContain('id="audio-scope"');
    expect(html).not.toContain("REFERENCE TIME");
  });

  it("matches the transmitted frame near a minute boundary when offsetMs is non-zero", () => {
    const date = new Date("2026-12-25T10:05:58.000Z");
    const offsetMs = 1500;
    const transmitted = frameAt("dcf77", date, offsetMs).frame;
    const monitor = transmissionFrame("dcf77", date, offsetMs);
    const bars = frameBars("dcf77", date, offsetMs);
    expect(monitor.symbols).toEqual(transmitted.symbols);
    expect(bars.map((bar) => bar.symbol)).toEqual(transmitted.symbols);
    const doubled = frameAt("dcf77", new Date(date.getTime() + offsetMs), offsetMs).frame;
    expect(doubled.symbols).not.toEqual(transmitted.symbols);
  });

  it("highlights the same adjusted second used by the minute frame when offsetMs is non-zero", () => {
    const date = new Date("2026-12-25T10:05:58.000Z");
    const offsetMs = 1500;
    const reference = adjustedReference(date, offsetMs);
    const html = renderSignalMonitor("dcf77", date, false, offsetMs);
    expect(monitorSecond(date, offsetMs)).toBe(reference.getSeconds());
    expect(html).toContain(`DCF77 · ${reference.getSeconds()}/60s`);
    expect(html).toContain(`data-second="${reference.getSeconds()}"`);
    expect(html).toMatch(new RegExp(`frame-bar[^"]*now[^"]*" data-second="${reference.getSeconds()}"`));
    const bars = frameBars("dcf77", reference, 0);
    expect(bars.map((bar) => bar.symbol)).toEqual(frameAt("dcf77", date, offsetMs).frame.symbols);
  });
});
