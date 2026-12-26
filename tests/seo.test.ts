import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import swSource from "../src/sw.ts?raw";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const robots = readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8");
const sitemap = readFileSync(new URL("../public/sitemap.xml", import.meta.url), "utf8");
const manifest = JSON.parse(readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8")) as {
  name: string;
  short_name: string;
};

describe("SEO metadata and crawler files", () => {
  it("uses the search title while keeping the installed app name", () => {
    expect(html).toContain("<title>resyn.ch — Sync Radio-Controlled Watches (WWVB, DCF77, JJY, MSF, BPC)</title>");
    expect(html).toContain('apple-mobile-web-app-title" content="resyn.ch"');
    expect(html).toContain('og:site_name" content="resyn.ch"');
    expect(manifest.name).toBe("resyn.ch");
    expect(manifest.short_name).toBe("resyn.ch");
    expect(html.toLowerCase()).not.toContain("oled radio timecode");
  });

  it("publishes WebApplication structured data for resyn.ch", () => {
    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(match).toBeTruthy();
    const data = JSON.parse(match![1]!) as Record<string, unknown>;
    expect(data).toMatchObject({
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "resyn.ch",
      url: "https://resyn.ch/",
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      image: "https://resyn.ch/og-image.png",
      codeRepository: "https://github.com/maxtannahill/resyn.ch",
    });
    const description = String(data.description);
    for (const token of ["WWVB", "DCF77", "JJY", "MSF", "BPC", "Citizen", "Casio", "Seiko", "Junghans"]) {
      expect(description).toContain(token);
    }
  });

  it("includes a noscript fallback that names the supported watches and signals", () => {
    expect(html).toContain("<noscript>");
    expect(html).toContain("JavaScript and Web Audio are required");
    for (const token of ["Citizen", "Casio", "Seiko", "Junghans", "WWVB", "DCF77", "JJY", "MSF", "BPC"]) {
      expect(html).toContain(token);
    }
  });

  it("allows crawlers and lists the home URL without precaching crawler files", () => {
    expect(robots).toBe("User-agent: *\nAllow: /\nSitemap: https://resyn.ch/sitemap.xml\n");
    expect(sitemap).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
    expect(sitemap).not.toContain('xmlns="https://www.sitemaps.org/schemas/sitemap/0.9"');
    expect(sitemap).toContain("<loc>https://resyn.ch/</loc>");
    expect(swSource).not.toContain("robots.txt");
    expect(swSource).not.toContain("sitemap.xml");
  });
});
