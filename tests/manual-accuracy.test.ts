import { describe, expect, it } from "vitest";
import { buildInstructions, compactGuide, junghansNeedsLocalAdjust } from "../src/instructions";
import { recommend } from "../src/recommend";
import { parseConfig } from "../src/urlState";
import { watchById, WATCHES } from "../src/watches";

function instructionText(watchId: string, timeZone = "Asia/Tokyo", locationName = "Tokyo"): string {
  const watch = watchById(watchId);
  const rec = recommend("phone", timeZone, watch.id, locationName);
  return buildInstructions({
    device: "phone",
    watch,
    station: rec.station,
    home: rec.home,
    listen: rec.listen,
    temporaryCity: rec.temporaryCity,
    locationName,
    timeZone,
  }).map((step) => `${step.title} ${step.detail}`).join(" ");
}

describe("manual-accuracy catalogue", () => {
  it("stores antenna, duration, pairing, and city-selection on every watch", () => {
    for (const watch of WATCHES) {
      expect(watch.antenna.length).toBeGreaterThan(0);
      expect(watch.receptionDuration.length).toBeGreaterThan(0);
      expect(["city-code", "utc-offset", "autoscan"]).toContain(watch.citySelection);
    }
    expect(watchById("generic").family).toBe("generic");
    expect(watchById("generic").antenna).toContain("manual");
  });

  it("uses Citizen calibre antenna, duration, and RX details", () => {
    expect(watchById("citizen-at8020-54l")).toMatchObject({ calibre: "H800", antenna: "9 o'clock", receptionDuration: "2–30 minutes" });
    expect(watchById("citizen-at8185-62e")).toMatchObject({ calibre: "H800", antenna: "9 o'clock", receptionDuration: "2–30 minutes" });
    expect(instructionText("citizen-at8020-54l")).toContain("chronograph 1/20-second hand");
    expect(watchById("citizen-jy8078-01l")).toMatchObject({ calibre: "U680", antenna: "9 o'clock", receptionDuration: "2–15 minutes" });
    expect(compactGuide({
      device: "phone",
      watch: watchById("citizen-jy8078-01l"),
      home: recommend("phone", "Asia/Tokyo", "citizen-jy8078-01l", "Tokyo").home,
      listen: recommend("phone", "Asia/Tokyo", "citizen-jy8078-01l", "Tokyo").listen,
      temporaryCity: false,
    })[1]).toContain("TME, CAL, or RX-S");
    expect(instructionText("citizen-jy8078-01l")).toContain("digital display 1");
    expect(instructionText("citizen-jy8078-01l")).toContain("digital display 2");
    expect(watchById("citizen-cb5887-55h").antenna).toBe("7 o'clock");
    expect(watchById("citizen-cb5921-59x").antenna).toBe("7 o'clock");
    expect(watchById("citizen-by1010-57l").citySelection).toBe("utc-offset");
    expect(instructionText("citizen-by1010-57l", "Asia/Tokyo", "Tokyo")).toContain("second hand at position 9");
    expect(instructionText("citizen-by1010-57l", "Asia/Tokyo", "Tokyo")).not.toContain("hour mark");
    expect(watchById("citizen-cb0300-53l")).toMatchObject({ antenna: "9 o'clock", receptionDuration: "2–15 minutes" });
  });

  it("splits Casio models and uses 12 o'clock antennas with the verified buttons", () => {
    for (const watch of WATCHES.filter((item) => item.brand === "Casio")) {
      expect(watch.antenna).toBe("12 o'clock");
    }
    expect(watchById("casio-ocw-s7000").calibre).toBe("5701");
    expect(watchById("casio-ocw-p2000").calibre).toBe("5624");
    expect(instructionText("casio-ocw-s7000")).toContain("Stopwatch Mode");
    expect(instructionText("casio-ocw-s7000")).toContain("points to R");
    expect(instructionText("casio-ocw-p2000")).toContain("Calendar Mode");
    expect(instructionText("casio-ocw-p2000")).toContain("points to RC");
    expect(watchById("casio-ocw-t200").citySelection).toBe("utc-offset");
    expect(instructionText("casio-ocw-t200")).toContain("first click");
    expect(instructionText("casio-ocw-t200")).toContain("UTC offset");
    expect(instructionText("casio-mtg-b3000")).toContain("second click");
    expect(instructionText("casio-mtg-b3000")).toContain("UTC offset");
    expect(instructionText("casio-gwf-a1000")).toContain("second click");
    expect(instructionText("casio-gmw-b5000")).toContain("RCVD");
    expect(instructionText("casio-gmw-b5000")).toContain("no analogue second hand");
    expect(instructionText("casio-gmw-b5000")).toContain("Press any button to end an active phone connection");
    expect(instructionText("casio-liw-m700d")).toContain("READY (R)");
    expect(instructionText("casio-prw-61")).toContain("[RC !]");
    expect(instructionText("casio-prw-35")).toContain("RC Hold");
    expect(instructionText("casio-prw-35")).toContain("upper-left E");
    expect(instructionText("casio-wva-m630")).toContain("lower-right button C");
    expect(watchById("casio-wva-m630").receptionDuration).toBe("3–8 minutes (up to 16)");
    expect(instructionText("casio-wvq-m410")).toContain("upper-left button A");
  });

  it("splits Seiko calibres and station lists", () => {
    expect(watchById("seiko-8b63").stations).toEqual(["jjy40", "jjy60", "wwvb", "dcf77", "msf", "bpc"]);
    expect(watchById("seiko-8b92").stations).toEqual(["jjy40", "jjy60", "wwvb", "dcf77", "bpc"]);
    expect(watchById("seiko-8b92").stations).not.toContain("msf");
    expect(watchById("seiko-7b26").stations).toEqual(["jjy40", "jjy60", "wwvb", "dcf77"]);
    expect(instructionText("seiko-8b63")).toContain("hold button A");
    expect(instructionText("seiko-8b92")).toContain("hold button B");
    expect(instructionText("seiko-7b26")).toContain("hold button A");
    expect(watchById("seiko-8b63").antenna).toBe("9 o'clock");
  });

  it("splits Junghans sleep-mode guidance and WWVB Pacific exemptions", () => {
    expect(instructionText("junghans-mega-j101", "Europe/Berlin", "Berlin")).toContain("9 seconds");
    expect(instructionText("junghans-mega-solar", "Europe/Berlin", "Berlin")).not.toContain("9 seconds");
    expect(instructionText("junghans-mega-solar", "Europe/Berlin", "Berlin")).toContain("72 hours");
    expect(junghansNeedsLocalAdjust("America/Los_Angeles", "wwvb")).toBe(false);
    expect(junghansNeedsLocalAdjust("America/Vancouver", "wwvb")).toBe(false);
    expect(junghansNeedsLocalAdjust("America/New_York", "wwvb")).toBe(true);
    expect(junghansNeedsLocalAdjust("America/Chicago", "wwvb")).toBe(true);
    expect(junghansNeedsLocalAdjust("America/Denver", "wwvb")).toBe(true);
    expect(junghansNeedsLocalAdjust("Pacific/Honolulu", "wwvb")).toBe(true);
  });

  it("aliases legacy watch IDs in URLs", () => {
    const fallback = { device: "desktop" as const, loc: "UTC", watch: "generic" };
    expect(parseConfig("?watch=casio-protrek", fallback).watch).toBe("casio-prw-61");
    expect(parseConfig("?watch=casio-waveceptor", fallback).watch).toBe("casio-wva-m630");
    expect(parseConfig("?watch=seiko-7b-8b", fallback).watch).toBe("seiko-8b63");
    expect(watchById("casio-protrek-prw").id).toBe("casio-prw-61");
    expect(watchById("seiko-radio-sync").id).toBe("seiko-8b63");
  });
});
