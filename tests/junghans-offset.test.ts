import { describe, expect, it } from "vitest";
import { buildInstructions, compactGuide, junghansNeedsLocalAdjust } from "../src/instructions";
import { recommend } from "../src/recommend";
import { watchById } from "../src/watches";

const watches = ["junghans-mega-j101", "junghans-mega-solar"] as const;

function rendered(watchId: string, timeZone: string, locationName: string): string {
  const watch = watchById(watchId);
  const rec = recommend("phone", timeZone, watch.id, locationName);
  const guide = compactGuide({
    device: "phone",
    watch,
    home: rec.home,
    listen: rec.listen,
    temporaryCity: rec.temporaryCity,
    timeZone,
    station: rec.station,
    unsupportedHomeOffset: rec.unsupportedHomeOffset,
  });
  const steps = buildInstructions({
    device: "phone",
    watch,
    station: rec.station,
    home: rec.home,
    listen: rec.listen,
    temporaryCity: rec.temporaryCity,
    locationName,
    timeZone,
    unsupportedHomeOffset: rec.unsupportedHomeOffset,
  });
  return [...guide, ...steps.map((step) => `${step.title} ${step.detail}`), rec.reason].join(" ");
}

describe("Junghans Autoscan offsets", () => {
  it("leaves London on MSF civil time with no hour-hand or minute correction", () => {
    for (const watchId of watches) {
      const rec = recommend("phone", "Europe/London", watchId, "London");
      expect(rec.station).toBe("msf");
      expect(junghansNeedsLocalAdjust("Europe/London", rec.station)).toBe(false);
      expect(rec.unsupportedHomeOffset).toBeUndefined();
      const text = rendered(watchId, "Europe/London", "London");
      expect(text.toLowerCase()).not.toContain("hour hand");
      expect(text).not.toMatch(/-60 min|−60 min|60 min/);
      expect(text).not.toMatch(/Borrow EUR|set EUR/);
    }
  });

  it("asks Athens for a whole-hour hand adjustment only", () => {
    for (const watchId of watches) {
      const rec = recommend("phone", "Europe/Athens", watchId, "Athens");
      expect(junghansNeedsLocalAdjust("Europe/Athens", rec.station)).toBe(true);
      const text = rendered(watchId, "Europe/Athens", "Athens");
      expect(text.toLowerCase()).toContain("hour hand");
      expect(text).not.toMatch(/adjust [+−-]?\d+ min|30 min|60 min/);
      expect(text).not.toMatch(/Borrow EUR|set EUR/);
    }
  });

  it("notes only the residual 30 minutes for New Delhi", () => {
    for (const watchId of watches) {
      const text = rendered(watchId, "Asia/Kolkata", "New Delhi");
      expect(text).toContain("30 min");
      expect(text.toLowerCase()).toContain("whole-hour");
      expect(text).not.toMatch(/210 min|270 min|330 min|−60 min|-60 min/);
      expect(text).not.toMatch(/Borrow EUR|set EUR|set JST|Borrow JST/);
    }
  });
});
