import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import swSource from "../src/sw.ts?raw";

const outDir = mkdtempSync(join(tmpdir(), "resyn-ch-sw-"));

afterAll(() => {
  rmSync(outDir, { recursive: true, force: true });
});

describe("service worker build cache", () => {
  it("builds a hashed resyn-ch cache and deletes only resyn-ch caches", () => {
    execFileSync("npx", ["vite", "build", "--outDir", outDir, "--emptyOutDir"], { cwd: process.cwd(), stdio: "pipe" });
    execFileSync("node", ["scripts/inject-sw-precache.mjs", outDir], { cwd: process.cwd(), stdio: "pipe" });
    const built = readFileSync(join(outDir, "sw.js"), "utf8");
    expect(swSource).toContain("resyn-ch-v1.1.1-__BUILD_HASH__");
    expect(swSource).toContain('key.startsWith("resyn-ch-")');
    expect(swSource).not.toContain("/og-image.png");
    expect(built).toMatch(/resyn-ch-v1\.1\.1-[0-9a-f]{10}/);
    expect(built).not.toContain("__BUILD_HASH__");
    expect(built).toMatch(/startsWith\([`'"]resyn-ch-[`'"]\)/);
    expect(built).not.toContain("/og-image.png");
    expect(built).not.toContain("/icons/");
    expect(built).not.toContain("robots.txt");
    expect(built).not.toContain("sitemap.xml");
  }, 20000);

  it("changes the SW cache hash when index.html or manifest.webmanifest content changes", () => {
    execFileSync("npx", ["vite", "build", "--outDir", outDir, "--emptyOutDir"], { cwd: process.cwd(), stdio: "pipe" });
    const htmlDir = mkdtempSync(join(tmpdir(), "resyn-ch-sw-html-"));
    const manifestDir = mkdtempSync(join(tmpdir(), "resyn-ch-sw-manifest-"));
    try {
      cpSync(outDir, htmlDir, { recursive: true });
      cpSync(outDir, manifestDir, { recursive: true });
      writeFileSync(join(htmlDir, "index.html"), `${readFileSync(join(htmlDir, "index.html"), "utf8")}\n<!-- hash-bump -->\n`);
      writeFileSync(join(manifestDir, "manifest.webmanifest"), `${readFileSync(join(manifestDir, "manifest.webmanifest"), "utf8")}\n`);
      execFileSync("node", ["scripts/inject-sw-precache.mjs", outDir], { cwd: process.cwd(), stdio: "pipe" });
      execFileSync("node", ["scripts/inject-sw-precache.mjs", htmlDir], { cwd: process.cwd(), stdio: "pipe" });
      execFileSync("node", ["scripts/inject-sw-precache.mjs", manifestDir], { cwd: process.cwd(), stdio: "pipe" });
      const original = readFileSync(join(outDir, "sw.js"), "utf8").match(/resyn-ch-v1\.1\.1-[0-9a-f]{10}/)?.[0];
      expect(original).toBeTruthy();
      const htmlHash = readFileSync(join(htmlDir, "sw.js"), "utf8").match(/resyn-ch-v1\.1\.1-[0-9a-f]{10}/)?.[0];
      const manifestHash = readFileSync(join(manifestDir, "sw.js"), "utf8").match(/resyn-ch-v1\.1\.1-[0-9a-f]{10}/)?.[0];
      expect(htmlHash).toBeTruthy();
      expect(manifestHash).toBeTruthy();
      expect(htmlHash).not.toBe(original);
      expect(manifestHash).not.toBe(original);
      expect(htmlHash).not.toBe(manifestHash);
    } finally {
      rmSync(htmlDir, { recursive: true, force: true });
      rmSync(manifestDir, { recursive: true, force: true });
    }
  }, 20000);
});
