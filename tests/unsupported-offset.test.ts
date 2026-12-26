import { describe, expect, it } from "vitest";
import { buildInstructions, compactGuide } from "../src/instructions";
import { recommend } from "../src/recommend";
import { watchById } from "../src/watches";

describe("unsupported home offsets", () => {
  it("keeps the real KHI hint and requires a 30-minute correction for Citizen E660 in New Delhi", () => {
    const watch = watchById("citizen-cb5887-55h");
    const rec = recommend("phone", "Asia/Kolkata", watch.id, "New Delhi");
    expect(rec.home.code).toBe("KHI");
    expect(rec.home.hint).toBe("13-second mark");
    expect(rec.unsupportedHomeOffset).toEqual({
      targetOffsetMinutes: 330,
      cityOffsetMinutes: 300,
      deltaMinutes: 30,
    });
    expect(rec.listen.code).toBe("BJS");
    const guide = compactGuide({
      device: "phone",
      watch,
      home: rec.home,
      listen: rec.listen,
      temporaryCity: rec.temporaryCity,
      timeZone: "Asia/Kolkata",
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
      locationName: "New Delhi",
      timeZone: "Asia/Kolkata",
      unsupportedHomeOffset: rec.unsupportedHomeOffset,
    });
    const text = [...guide, ...steps.map((step) => `${step.title} ${step.detail}`)].join(" ");
    expect(guide).toHaveLength(3);
    expect(guide[0]).toContain("Turn volume to maximum.");
    expect(text).toContain("13-second mark");
    expect(text).toContain("KHI");
    expect(text).toContain("+30 min");
    expect(text).toMatch(/30 minutes/);
    expect(text.toLowerCase()).toContain("manual");
    expect(text).not.toContain("at the this watch has no");
    expect(text).not.toContain("this watch has no half-hour city for this place");
    expect(text.toLowerCase()).not.toContain("shows new delhi time");
    expect(text).toContain("does not show New Delhi time");
  });
});
