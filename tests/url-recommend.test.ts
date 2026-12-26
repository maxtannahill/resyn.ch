import { describe, expect, it } from "vitest";
import { detectDevice } from "../src/devices";
import { clampHarmonic, profileFor, recommend, resolveRecommendation, usableAudioCeiling, validHarmonics } from "../src/recommend";
import { baseUrlDefaults, parseConfig, persistedSearch, serializeConfig } from "../src/urlState";
import { STATIONS } from "../src/stations";
import { buildInstructions, compactGuide, junghansNeedsLocalAdjust } from "../src/instructions";
import { groupWatchesByBrand, searchWatches, watchById } from "../src/watches";
import { locationForZone, offsetLabel, searchLocations, sortLocationsByOffset } from "../src/locations";
import { zonedParts } from "../src/time";
import { DEVICES } from "../src/devices";

const fallback = { device: "desktop" as const, loc: "UTC", watch: "generic" };

describe("URL state", () => {
  it("hydrates a shared setup and omits default overrides", () => {
    const parsed = parseConfig("?device=phone&loc=Asia/Singapore&watch=citizen-at8020-54l", fallback);
    expect(parsed).toMatchObject({ device: "phone", loc: "Asia/Singapore", watch: "citizen-at8020-54l" });
    const query = serializeConfig(parsed, { station: "jjy40", harmonic: 3, wave: "square", gain: 0.06, offset: 0 });
    expect(query).toBe("?device=phone&loc=Asia%2FSingapore&watch=citizen-at8020-54l");
  });

  it("maps legacy iOS and Android device links to Phone", () => {
    expect(parseConfig("?device=ios&loc=Asia/Singapore&watch=citizen-at8020-54l", fallback).device).toBe("phone");
    expect(parseConfig("?device=android&loc=Asia/Singapore&watch=citizen-at8020-54l", fallback).device).toBe("phone");
  });

  it("persists boost in the query string", () => {
    const parsed = parseConfig("?device=phone&loc=Asia/Singapore&watch=citizen-at8020-54l&boost=1", fallback);
    expect(parsed.boost).toBe(true);
    const query = serializeConfig(parsed, { station: "jjy40", harmonic: 3, wave: "square", gain: 0.06, offset: 0 });
    expect(query).toContain("boost=1");
    expect(parseConfig(query, fallback).boost).toBe(true);
  });

  it("round-trips advanced overrides", () => {
    const parsed = parseConfig("?device=wired&loc=Europe/London&watch=generic&station=msf&harmonic=3&wave=sawtooth&gain=0.08&offset=-120", fallback);
    expect(parsed.station).toBe("msf");
    expect(parsed.harmonic).toBe(3);
    expect(parsed.wave).toBe("sawtooth");
    expect(parsed.gain).toBe(0.08);
    expect(parsed.offset).toBe(-120);
    const again = parseConfig(serializeConfig(parsed, { station: "dcf77", harmonic: 4, wave: "square", gain: 0.06, offset: 0 }), fallback);
    expect(again).toMatchObject(parsed);
  });

  it("ignores unknown values", () => {
    const parsed = parseConfig("?device=toaster&watch=nope&station=gps&harmonic=99", fallback);
    expect(parsed.device).toBe("desktop");
    expect(parsed.watch).toBe("generic");
    expect(parsed.station).toBeUndefined();
    expect(parsed.harmonic).toBeUndefined();
  });

  it("defaults to UTC when the query string has no place", () => {
    const parsed = parseConfig("", { device: "desktop", loc: "UTC", watch: "citizen-at8020-54l" });
    expect(parsed.loc).toBe("UTC");
    expect(locationForZone(parsed.loc).name).toBe("UTC");
    expect(offsetLabel("UTC", new Date("2026-12-25T12:00:00Z"))).toBe("UTC+0");
  });

  it("keeps a bookmarked place from the query string", () => {
    const parsed = parseConfig("?loc=Asia/Singapore", { device: "desktop", loc: "UTC", watch: "generic" });
    expect(parsed.loc).toBe("Asia/Singapore");
  });

  it("falls back when loc is invalid, empty, too long, or HTML-like", () => {
    const home = { device: "desktop" as const, loc: "UTC", watch: "generic" };
    expect(parseConfig("?loc=not-a-zone", home).loc).toBe("UTC");
    expect(parseConfig("?loc=", home).loc).toBe("UTC");
    expect(parseConfig(`?loc=${"A".repeat(80)}`, home).loc).toBe("UTC");
    expect(parseConfig("?loc=<script>alert(1)</script>", home).loc).toBe("UTC");
    expect(parseConfig("?loc=Asia/Singapore", home).loc).toBe("Asia/Singapore");
  });

  it("keeps station and harmonic overrides after load, persist, and reload", () => {
    const home = { device: "desktop" as const, loc: "UTC", watch: "citizen-at8020-54l" };
    const loaded = parseConfig("?device=desktop&loc=UTC&watch=citizen-at8020-54l&station=jjy40&harmonic=3&wave=sawtooth", home);
    expect(loaded.station).toBe("jjy40");
    expect(loaded.harmonic).toBe(3);
    const defaults = baseUrlDefaults(loaded);
    expect(defaults.station).not.toBe("jjy40");
    const persisted = persistedSearch(loaded, home);
    expect(persisted).toContain("station=jjy40");
    expect(persisted).toContain("harmonic=3");
    expect(persisted).toContain("wave=sawtooth");
    const reloaded = parseConfig(persisted, home);
    expect(reloaded.station).toBe("jjy40");
    expect(reloaded.harmonic).toBe(3);
    expect(serializeConfig(reloaded, defaults)).toContain("station=jjy40");
  });

  it("persists a custom station and harmonic chosen in Signal details", () => {
    const home = { device: "desktop" as const, loc: "UTC", watch: "citizen-at8020-54l" };
    const selected = parseConfig("?device=desktop&loc=UTC&watch=citizen-at8020-54l", home);
    selected.station = "jjy40";
    selected.harmonic = 3;
    const persisted = persistedSearch(selected, home);
    expect(persisted).toContain("station=jjy40");
    expect(persisted).toContain("harmonic=3");
    expect(parseConfig(persisted, home)).toMatchObject({ station: "jjy40", harmonic: 3 });
  });

  it("clamps out-of-band URL harmonics for the selected station", () => {
    expect(parseConfig("?station=dcf77&harmonic=2", fallback).harmonic).toBe(4);
    expect(parseConfig("?station=bpc&harmonic=2", fallback).harmonic).toBe(4);
    expect(parseConfig("?station=msf&harmonic=2", fallback).harmonic).toBe(3);
  });
});

describe("place order", () => {
  it("sorts places from the most negative UTC offset through UTC+0", () => {
    const now = new Date("2026-12-25T12:00:00Z");
    const ordered = sortLocationsByOffset(searchLocations("", now), now);
    const offsets = ordered.map((location) => location.timeZone);
    expect(offsets[0]).toBe("Pacific/Honolulu");
    expect(offsets.indexOf("UTC")).toBeGreaterThan(offsets.indexOf("America/Los_Angeles"));
    expect(offsets.indexOf("Asia/Tokyo")).toBeGreaterThan(offsets.indexOf("UTC"));
    expect(offsets.at(-1)).toBe("Pacific/Auckland");
    for (let i = 1; i < ordered.length; i++) {
      expect(zonedParts(now, ordered[i]!.timeZone).offsetMin).toBeGreaterThanOrEqual(zonedParts(now, ordered[i - 1]!.timeZone).offsetMin);
    }
    expect(offsetLabel(ordered[0]!.timeZone, now)).toBe("UTC−10");
    expect(offsetLabel("UTC", now)).toBe("UTC+0");
  });
});

describe("device profiles", () => {
  it("exposes the three selectable device profiles", () => {
    expect(DEVICES.map((device) => device.id)).toEqual(["phone", "desktop", "wired"]);
  });

  it("gives phones the iPhone speaker curve, including JJY40 at 13.33 kHz", () => {
    const jjy40 = profileFor("phone", "jjy40");
    expect(jjy40.harmonic).toBe(3);
    expect(jjy40.baseHz).toBeCloseTo(40000 / 3, 5);
    const rec = recommend("phone", "Asia/Tokyo", "citizen-at8020-54l", "Tokyo");
    expect(rec.station === "jjy40" || rec.station === "jjy60").toBe(true);
    if (rec.station === "jjy40") {
      expect(rec.profile.harmonic).toBe(3);
      expect(rec.profile.baseHz).toBeCloseTo(40000 / 3, 5);
    }
  });
});

describe("recommendation", () => {
  it("keeps the flagship Citizen on BPC in Singapore so the crown stays put", () => {
    const rec = recommend("phone", "Asia/Singapore", "citizen-at8020-54l", "Singapore");
    expect(rec.station).toBe("bpc");
    expect(rec.boost).toBe(false);
    expect(rec.boostAvailable).toBe(true);
    expect(rec.home.code).toBe("BJS/HKG");
    expect(rec.listen.code).toBe("BJS/HKG");
    expect(rec.temporaryCity).toBe(false);
    const guide = compactGuide({
      device: "phone",
      watch: watchById("citizen-at8020-54l"),
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
    });
    expect(guide).toHaveLength(3);
    expect(guide.join(" ")).toContain("RX");
    expect(guide.join(" ")).not.toContain("TYO");
    const steps = buildInstructions({
      device: "phone",
      watch: watchById("citizen-at8020-54l"),
      station: rec.station,
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
      locationName: "Singapore",
    });
    const text = steps.map((step) => `${step.title} ${step.detail}`).join(" ");
    expect(text).toContain("BJS/HKG");
    expect(text).toContain("RX");
    expect(text).toContain("Prepare the phone");
    expect(text).toContain("Turn media volume all the way up and keep this screen awake until the watch finishes.");
    expect(text.toLowerCase()).not.toContain("silent switch");
    expect(guide.join(" ")).toContain("Turn volume to maximum.");
    expect(guide.join(" ").toLowerCase()).not.toContain("silent switch");
  });

  it("updates the on-screen guide when Boost is toggled on and off", () => {
    const watch = watchById("citizen-at8020-54l");
    const off = recommend("phone", "Asia/Singapore", "citizen-at8020-54l", "Singapore", false);
    const on = recommend("phone", "Asia/Singapore", "citizen-at8020-54l", "Singapore", true);
    const guideOff = compactGuide({
      device: "phone",
      watch,
      home: off.home,
      listen: off.listen,
      temporaryCity: off.temporaryCity,
    });
    const guideOn = compactGuide({
      device: "phone",
      watch,
      home: on.home,
      listen: on.listen,
      temporaryCity: on.temporaryCity,
    });
    expect(guideOff).toHaveLength(3);
    expect(guideOn).toHaveLength(3);
    expect(guideOff.join(" ")).not.toContain("TYO");
    expect(guideOn.join(" ")).toContain("TYO");
    expect(guideOn.join(" ")).toContain("BJS/HKG");
    expect(guideOff.join(" ")).toContain("Turn volume to maximum.");
  });

  it("switches boost mode to JJY 40 kHz and the TYO city change", () => {
    const rec = recommend("phone", "Asia/Singapore", "citizen-at8020-54l", "Singapore", true);
    expect(rec.station).toBe("jjy40");
    expect(rec.boost).toBe(true);
    expect(rec.profile.harmonic).toBe(3);
    expect(rec.profile.baseHz).toBeCloseTo(40000 / 3, 5);
    expect(rec.listen.code).toBe("TYO");
    expect(rec.temporaryCity).toBe(true);
    const guide = compactGuide({
      device: "phone",
      watch: watchById("citizen-at8020-54l"),
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
    });
    const text = guide.join(" ");
    expect(text).toContain("TYO");
    expect(text).toContain("RX");
    expect(text).toContain("BJS/HKG");
  });

  it("asks a Casio in Singapore to borrow a city that can receive", () => {
    const rec = recommend("phone", "Asia/Singapore", "casio-gw-m5610u", "Singapore");
    expect(rec.station).toBe("bpc");
    expect(rec.home.code).toBe("SIN");
    expect(rec.home.receives).toBe(false);
    expect(rec.listen.code).toBe("HKG");
    expect(rec.temporaryCity).toBe(true);
    const guide = compactGuide({
      device: "phone",
      watch: watchById("casio-gw-m5610u"),
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
    });
    expect(guide.join(" ")).toContain("HKG");
    expect(guide.join(" ")).toContain("SIN");
  });

  it("ignores boost when the watch is already on an easy station", () => {
    const rec = recommend("phone", "Asia/Tokyo", "citizen-at8020-54l", "Tokyo", true);
    expect(rec.boostAvailable).toBe(false);
    expect(rec.boost).toBe(false);
    expect(rec.station === "jjy40" || rec.station === "jjy60").toBe(true);
  });

  it("offers a silent 20 kHz profile on wired earphones", () => {
    const profile = profileFor("wired", "jjy40");
    expect(profile.harmonic).toBe(2);
    expect(profile.baseHz).toBe(20000);
    expect(profile.audible).toBe(false);
  });

  it("rejects DCF77/2, BPC/2, and MSF/2 at 44.1 kHz and 48 kHz", () => {
    for (const sampleRate of [44100, 48000]) {
      const ceiling = usableAudioCeiling(sampleRate);
      expect(ceiling).toBe(Math.min(22000, sampleRate * 0.48));
      for (const station of ["dcf77", "bpc", "msf"] as const) {
        expect(STATIONS[station].carrierHz / 2).toBeGreaterThan(ceiling);
        expect(validHarmonics(station, sampleRate)).not.toContain(2);
        expect(clampHarmonic(station, 2, "phone", sampleRate)).not.toBe(2);
        expect(profileFor("phone", station, 2, sampleRate).harmonic).not.toBe(2);
        expect(profileFor("phone", station, 2, sampleRate).baseHz).toBeLessThanOrEqual(ceiling);
        const resolved = resolveRecommendation("phone", "UTC", "generic", "UTC", false, 2, station, sampleRate);
        expect(resolved.profile.harmonic).not.toBe(2);
        expect(resolved.profile.baseHz).toBeLessThanOrEqual(ceiling);
      }
    }
  });

  it("uses DCF77 harmonic 5 on a phone in Berlin for a generic watch", () => {
    const rec = recommend("phone", "Europe/Berlin", "generic", "Berlin");
    expect(rec.station).toBe("dcf77");
    expect(rec.profile.harmonic).toBe(5);
    expect(rec.profile.baseHz).toBeCloseTo(15500, 5);
  });

  it("uses DCF77 for the UTC default place", () => {
    const rec = recommend("phone", "UTC", "citizen-at8020-54l", "UTC");
    expect(rec.station).toBe("dcf77");
    expect(locationForZone("UTC").region).toBe("europe");
  });

  it("keeps Singapore, London, New York, and Tokyo easy to resolve", () => {
    expect(locationForZone("Asia/Singapore").name).toBe("Singapore");
    expect(locationForZone("Europe/London").name).toBe("London");
    expect(locationForZone("America/New_York").name).toBe("New York");
    expect(locationForZone("Asia/Tokyo").name).toBe("Tokyo");
  });
});

describe("generic watch", () => {
  it("names the fallback watch without station jargon", () => {
    const watch = watchById("generic");
    expect(watch.brand).toBe("Other");
    expect(watch.model).toBe("Radio watch");
    expect(watch.name).toBe("Any radio-controlled watch");
    expect(`${watch.brand} ${watch.model}`).toBe("Other Radio watch");
    expect(watch.model).not.toContain("Any station");
  });

  it("keeps Boost off instructions free of ANY and city-change steps", () => {
    const watch = watchById("generic");
    const rec = recommend("phone", "Asia/Singapore", "generic", "Singapore", false);
    expect(rec.boost).toBe(false);
    expect(rec.temporaryCity).toBe(false);
    expect(rec.home.code).not.toBe("ANY");
    expect(rec.listen.code).not.toBe("ANY");
    const guide = compactGuide({
      device: "phone",
      watch,
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
    });
    expect(guide).toEqual([
      "Turn volume to maximum.",
      "Start the watch receive mode.",
      "Lay the watch by the speaker and wait.",
    ]);
    const steps = buildInstructions({
      device: "phone",
      watch,
      station: rec.station,
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
      locationName: "Singapore",
    });
    const text = [guide.join(" "), ...steps.map((step) => `${step.title} ${step.detail}`)].join(" ");
    expect(text).not.toContain("ANY");
    expect(text).not.toContain("Tokyo (TYO)");
    expect(text).not.toContain("your home city");
  });

  it("shows Tokyo and a home-city restore when Boost is on for a generic watch", () => {
    const watch = watchById("generic");
    for (const place of [
      { loc: "Asia/Singapore", name: "Singapore" },
      { loc: "Europe/Berlin", name: "Berlin" },
    ]) {
      const rec = recommend("phone", place.loc, "generic", place.name, true);
      expect(rec.boost).toBe(true);
      expect(rec.station).toBe("jjy40");
      expect(rec.listen.code).toBe("TYO");
      expect(rec.listen.label).toBe("Tokyo");
      expect(rec.temporaryCity).toBe(true);
      expect(rec.home.code).not.toBe("ANY");
      const guide = compactGuide({
        device: "phone",
        watch,
        home: rec.home,
        listen: rec.listen,
        temporaryCity: rec.temporaryCity,
      });
      expect(guide).toEqual([
        "Turn volume to maximum.",
        "Set the watch city to Tokyo (TYO). Start the watch receive mode. Lay the watch by the speaker and wait.",
        "After it locks, set the city back to your home city.",
      ]);
      const steps = buildInstructions({
        device: "phone",
        watch,
        station: rec.station,
        home: rec.home,
        listen: rec.listen,
        temporaryCity: rec.temporaryCity,
        locationName: place.name,
      });
      const text = steps.map((step) => `${step.title} ${step.detail}`).join(" ");
      expect(rec.unsupportedHomeOffset).toBeUndefined();
      expect(text).not.toContain("no selectable city");
      expect(text).not.toContain("+60");
      if (place.name === "Berlin") {
        expect(text).toContain("Tokyo");
        expect(text.toLowerCase()).toContain("home city");
      } else {
        expect(text).toContain("Temporarily set the watch city to Tokyo (TYO)");
        expect(text).toContain("Change the city back to your home city");
      }
      expect(text).not.toContain("ANY");
      expect(guide.join(" ")).not.toContain("ANY");
    }
  });
});

describe("Junghans and extra Casio watches", () => {
  it("lists Junghans MEGA without BPC and keeps OTHER last", () => {
    const mega = watchById("junghans-mega-j101");
    const solar = watchById("junghans-mega-solar");
    expect(mega.stations).toEqual(["jjy40", "jjy60", "wwvb", "dcf77", "msf"]);
    expect(solar.stations).toEqual(mega.stations);
    expect(mega.stations).not.toContain("bpc");
    expect(groupWatchesByBrand(searchWatches("")).map((group) => group.brand)).toEqual([
      "Casio",
      "Citizen",
      "Junghans",
      "Other",
      "Seiko",
    ]);
  });

  it("uses JJY in Singapore for Junghans and asks for the 3s corrector plus hour-hand reset", () => {
    const watch = watchById("junghans-mega-j101");
    const rec = recommend("phone", "Asia/Singapore", "junghans-mega-j101", "Singapore", false);
    expect(rec.station === "jjy40" || rec.station === "jjy60").toBe(true);
    expect(rec.station).not.toBe("bpc");
    expect(watch.stations.includes("bpc")).toBe(false);
    expect(junghansNeedsLocalAdjust("Asia/Singapore", rec.station)).toBe(true);
    const guide = compactGuide({
      device: "phone",
      watch,
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
      timeZone: "Asia/Singapore",
      station: rec.station,
    });
    expect(guide).toEqual([
      "Turn volume to maximum.",
      "Crown in, hold corrector 4s until second hand hits 10 o'clock, then 8 o'clock. Lay the watch by the speaker and wait.",
      "After it locks, set the hour hand back to your local time zone.",
    ]);
    expect(guide.join(" ")).toContain("Turn volume to maximum.");
    const steps = buildInstructions({
      device: "phone",
      watch,
      station: rec.station,
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
      locationName: "Singapore",
      timeZone: "Asia/Singapore",
    });
    const text = steps.map((step) => `${step.title} ${step.detail}`).join(" ");
    expect(text).toContain("Autoscan");
    expect(text).toContain("4 seconds");
    expect(text).toContain("10 o'clock");
    expect(text).toContain("8 o'clock");
    expect(text).toContain("9 seconds");
    expect(text).toContain("set the hour hand back to your local time zone");
    expect(text).not.toContain("Borrow JST");
    expect(text).not.toContain("set JST");
    expect(text).not.toContain("Home City code to set. This transmitter is sending BPC");
  });

  it("keeps Junghans on the local station in Berlin until Boost switches to JJY", () => {
    const watch = watchById("junghans-mega-solar");
    const off = recommend("phone", "Europe/Berlin", "junghans-mega-solar", "Berlin", false);
    const on = recommend("phone", "Europe/Berlin", "junghans-mega-solar", "Berlin", true);
    expect(off.station).toBe("dcf77");
    expect(off.boostAvailable).toBe(true);
    expect(junghansNeedsLocalAdjust("Europe/Berlin", "dcf77")).toBe(false);
    expect(compactGuide({
      device: "phone",
      watch,
      home: off.home,
      listen: off.listen,
      temporaryCity: off.temporaryCity,
      timeZone: "Europe/Berlin",
      station: off.station,
    })).toEqual([
      "Turn volume to maximum.",
      "Crown in, hold corrector 4s until second hand hits 10 o'clock, then 8 o'clock.",
      "Lay the watch by the speaker and wait.",
    ]);
    expect(on.boost).toBe(true);
    expect(on.station).toBe("jjy40");
    expect(compactGuide({
      device: "phone",
      watch,
      home: on.home,
      listen: on.listen,
      temporaryCity: on.temporaryCity,
      timeZone: "Europe/Berlin",
      station: on.station,
    })[2]).toBe("After it locks, set the hour hand back to your local time zone.");
    const steps = buildInstructions({
      device: "phone",
      watch,
      station: on.station,
      home: on.home,
      listen: on.listen,
      temporaryCity: on.temporaryCity,
      locationName: "Berlin",
      timeZone: "Europe/Berlin",
    });
    expect(steps.map((step) => `${step.title} ${step.detail}`).join(" ")).toContain("set the hour hand back to your local time zone");
  });

  it("gives split Pro Trek and Wave Ceptor models their own receive steps", () => {
    const trek = watchById("casio-prw-61");
    const wave = watchById("casio-wva-m630");
    expect(trek.stations).toEqual(["jjy40", "jjy60", "wwvb", "dcf77", "msf", "bpc"]);
    expect(wave.stations).toEqual(trek.stations);
    const trekRec = recommend("phone", "Asia/Tokyo", "casio-prw-61", "Tokyo");
    const waveRec = recommend("phone", "Asia/Tokyo", "casio-wva-m630", "Tokyo");
    expect(compactGuide({
      device: "phone",
      watch: trek,
      home: trekRec.home,
      listen: trekRec.listen,
      temporaryCity: trekRec.temporaryCity,
    })[1]).toBe("Enter R/C mode and hold bottom-right A until [RC !].");
    expect(compactGuide({
      device: "phone",
      watch: wave,
      home: waveRec.home,
      listen: waveRec.listen,
      temporaryCity: waveRec.temporaryCity,
    })[1]).toBe("Hold lower-right C until READY (R).");
    const trekSteps = buildInstructions({
      device: "phone",
      watch: trek,
      station: trekRec.station,
      home: trekRec.home,
      listen: trekRec.listen,
      temporaryCity: trekRec.temporaryCity,
      locationName: "Tokyo",
    });
    const waveSteps = buildInstructions({
      device: "phone",
      watch: wave,
      station: waveRec.station,
      home: waveRec.home,
      listen: waveRec.listen,
      temporaryCity: waveRec.temporaryCity,
      locationName: "Tokyo",
    });
    expect(trekSteps.map((step) => step.detail).join(" ")).toContain("[RC !]");
    expect(waveSteps.map((step) => step.detail).join(" ")).toContain("READY (R)");
    const singaporeWave = recommend("phone", "Asia/Singapore", "casio-wva-m630", "Singapore");
    expect(singaporeWave.home.code).toBe("HKG");
    expect(singaporeWave.listen.code).toBe("HKG");
  });
});

describe("watch search", () => {
  it("finds a watch from a brand and model typed together", () => {
    const hits = searchWatches("Casio GW-M5610U");
    expect(hits.some((watch) => watch.id === "casio-gw-m5610u")).toBe(true);
  });

  it("groups the picker by brand and hides brands that do not match search", () => {
    const all = groupWatchesByBrand(searchWatches(""));
    expect(all.map((group) => group.brand)).toEqual(["Casio", "Citizen", "Junghans", "Other", "Seiko"]);
    expect(all.find((group) => group.brand === "Other")?.watches.every((watch) => watch.family === "generic")).toBe(true);
    const casio = groupWatchesByBrand(searchWatches("H800"));
    expect(casio.map((group) => group.brand)).toEqual(["Citizen"]);
    const calibre = groupWatchesByBrand(searchWatches("3495"));
    expect(calibre).toHaveLength(1);
    expect(calibre[0]?.brand).toBe("Casio");
    expect(calibre[0]?.watches[0]?.model).toBe("GW-M5610U");
  });
});

describe("device detection", () => {
  it("recognises phones and desktops", () => {
    expect(detectDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "iPhone", 5)).toBe("phone");
    expect(detectDevice("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)", "iPad", 5)).toBe("phone");
    expect(detectDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 5)).toBe("phone");
    expect(detectDevice("Mozilla/5.0 (Linux; Android 15)", "Linux armv8l", 5)).toBe("phone");
    expect(detectDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 0)).toBe("desktop");
  });
});
