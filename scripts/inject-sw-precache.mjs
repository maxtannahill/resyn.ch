import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const distDir = process.argv[2] || "dist";
const excluded = new Set(["robots.txt", "sitemap.xml"]);
const assets = readdirSync(join(distDir, "assets"))
  .filter((name) => /\.(?:js|css)$/.test(name) && !excluded.has(name))
  .map((name) => `/assets/${name}`)
  .sort();
const swPath = join(distDir, "sw.js");
const source = readFileSync(swPath, "utf8");
const withAssets = source.replace(/["'`]__PRECACHE_ASSETS__["'`]/, assets.map((asset) => JSON.stringify(asset)).join(","));
if (withAssets === source) throw new Error("Service worker precache placeholder was not replaced");
const hash = createHash("sha256").update(withAssets).digest("hex").slice(0, 10);
const injected = withAssets.replace(/resyn-ch-__BUILD_HASH__/, `resyn-ch-${hash}`);
if (injected === withAssets) throw new Error("Service worker cache hash placeholder was not replaced");
writeFileSync(swPath, injected);
console.log(`Precached ${assets.length} built assets in sw.js as resyn-ch-${hash}`);
