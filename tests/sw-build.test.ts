import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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
    expect(swSource).toContain("resyn-ch-__BUILD_HASH__");
    expect(swSource).toContain('key.startsWith("resyn-ch-")');
    expect(built).toMatch(/resyn-ch-[0-9a-f]{10}/);
    expect(built).not.toContain("__BUILD_HASH__");
    expect(built).toMatch(/startsWith\([`'"]resyn-ch-[`'"]\)/);
    expect(built).not.toContain("/icons/");
    expect(built).not.toContain("robots.txt");
    expect(built).not.toContain("sitemap.xml");
  });
});
