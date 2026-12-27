import { describe, expect, it } from "vitest";
import {
  OFFLINE_SIGNAL,
  OFFLINE_ZONE,
  homeHref,
  offlineSignalNote,
  readOnline,
  renderSetupRow,
  renderTopHeader,
  zoneStatusText,
} from "../src/status";
import { cleanHomeUrl, isDefaultHome } from "../src/urlState";
import { LOCATIONS, locationForZone } from "../src/locations";

const tools = `<button id="advanced"></button>`;

describe("connectivity status", () => {
  it("treats a missing or true navigator.onLine as online", () => {
    expect(readOnline(undefined)).toBe(true);
    expect(readOnline({ onLine: true })).toBe(true);
    expect(readOnline({ onLine: false })).toBe(false);
  });

  it("keeps the online header to the home logo, resyn.ch name, and Signal Details button", () => {
    const html = renderTopHeader(true, tools);
    expect(html).toContain('class="home-link"');
    expect(html).toContain(`href="${homeHref()}"`);
    expect(html).toContain('aria-label="resyn.ch home"');
    expect(html).toContain("home-logo");
    expect(html).toContain("resyn.ch");
    expect(html).toContain('id="advanced"');
    expect(html).toContain('class="github-link"');
    expect(html).toContain('href="https://github.com/maxtannahill/resyn.ch"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('aria-label="View resyn.ch on GitHub"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('focusable="false"');
    expect(html.indexOf("github-link")).toBeLessThan(html.indexOf('id="advanced"'));
    expect(html).not.toContain("WATCH SYNC");
    expect(html).not.toContain('id="copy"');
    expect(html).not.toContain("OFFLINE");
    expect(html).not.toContain("SIGNAL");
    expect(html).not.toContain("AUDIO");
    expect(html).not.toContain("leds");
    expect(html).not.toContain("offline-pill");
  });

  it("shows the offline pill and clock warning only when disconnected", () => {
    const html = renderTopHeader(false, tools);
    expect(html).toContain("offline-pill");
    expect(html).toContain("OFFLINE");
    expect(html).not.toContain("SIGNAL");
    expect(html).not.toContain("AUDIO");
    expect(zoneStatusText("Singapore", "UTC+8", true)).toBe("Singapore · UTC+8");
    expect(zoneStatusText("Singapore", "UTC+8", false)).toBe(OFFLINE_ZONE);
    expect(offlineSignalNote(true)).toBeNull();
    expect(offlineSignalNote(false)).toBe(OFFLINE_SIGNAL);
  });

  it("resets a shared setup back to the clean home URL", () => {
    const home = { device: "desktop" as const, loc: "UTC", watch: "citizen-at8020-54l" };
    expect(isDefaultHome(home, home)).toBe(true);
    expect(isDefaultHome({ ...home, loc: "Asia/Singapore" }, home)).toBe(false);
    expect(cleanHomeUrl("/")).toBe("/");
    expect(homeHref()).toBe("./");
  });

  it("puts Watch, Place, and Boost on one setup row with ISO place codes", () => {
    const html = renderSetupRow("Citizen AT8020-54L", "🇸🇬", "SGP", false, false, "Singapore");
    expect(html).toContain('class="setup-row"');
    expect(html).toContain("Citizen AT8020-54L");
    expect(html).toContain("SGP");
    expect(html).toContain("Singapore");
    expect(html).toContain('class="place-iso"');
    expect(html).toContain('class="place-full"');
    expect(html).toContain('id="pick-watch"');
    expect(html).toContain('id="pick-place"');
    expect(html).toContain('id="boost"');
    expect(html).toContain('class="pill boost');
    expect(html).toContain(">BOOST<");
    expect(html).toContain('class="micro">BOOST</span>');
    expect(html).toContain('class="micro">WATCH</span>');
    expect(html).toContain('class="micro">PLACE</span>');
  });
});

describe("ISO place codes", () => {
  it("gives every listed place a 3-letter ISO code", () => {
    expect(LOCATIONS.every((location) => location.iso3.length === 3)).toBe(true);
    expect(locationForZone("Asia/Singapore").iso3).toBe("SGP");
    expect(locationForZone("Europe/London").iso3).toBe("GBR");
    expect(locationForZone("America/New_York").iso3).toBe("USA");
    expect(locationForZone("Europe/Berlin").iso3).toBe("DEU");
    expect(locationForZone("Asia/Tokyo").iso3).toBe("JPN");
    expect(locationForZone("Europe/Zurich").iso3).toBe("CHE");
    expect(locationForZone("UTC").iso3).toBe("UTC");
  });
});
