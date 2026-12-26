import { afterEach, describe, expect, it, vi } from "vitest";
import { placementReminder } from "../src/chrome";
import { compactGuide, junghansNeedsLocalAdjust } from "../src/instructions";
import { recommend } from "../src/recommend";
import { baseUrlDefaults } from "../src/urlState";
import { watchById } from "../src/watches";

afterEach(() => {
  vi.useRealTimers();
});

describe("reference date propagation", () => {
  it("uses the supplied summer date even when the system clock is in winter", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-15T12:00:00Z"));
    const summer = new Date("2026-07-15T12:00:00Z");
    const watch = watchById("junghans-mega-j101");
    const rec = recommend("phone", "UTC", watch.id, "UTC", false, 44100, summer);

    expect(junghansNeedsLocalAdjust("UTC", "msf", summer)).toBe(true);
    expect(junghansNeedsLocalAdjust("UTC", "msf")).toBe(false);

    const guide = compactGuide({
      device: "phone",
      watch,
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
      timeZone: "UTC",
      station: "msf",
      date: summer,
    }).join(" ");
    expect(guide.toLowerCase()).toContain("hour hand");

    const reminder = placementReminder({
      watch,
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
      timeZone: "UTC",
      station: "msf",
      date: summer,
    });
    expect(reminder.needed).toBe(true);
    expect(reminder.text.toLowerCase()).toContain("hour hand");

    const defaults = baseUrlDefaults({
      device: "phone",
      loc: "UTC",
      watch: watch.id,
    }, 44100, summer);
    expect(defaults.station).toBe(rec.station);
    expect(defaults.harmonic).toBe(rec.profile.harmonic);
    expect(rec.reason.toLowerCase()).toContain("hour hand");
  });
});
