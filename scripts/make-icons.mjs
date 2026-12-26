import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const required = [
  ["public/favicon.svg", 0, 0],
  ["public/favicon.png", 32, 32],
  ["public/apple-touch-icon.png", 180, 180],
  ["public/icon-192.png", 192, 192],
  ["public/icon-512.png", 512, 512],
  ["public/icon-192-maskable.png", 192, 192],
  ["public/icon-512-maskable.png", 512, 512],
  ["public/og-image.png", 1200, 630],
];

for (const [rel, width, height] of required) {
  const path = join(root, rel);
  if (!existsSync(path)) throw new Error(`Missing committed icon asset: ${rel}`);
  if (width === 0) continue;
  const buf = readFileSync(path);
  if (buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    throw new Error(`${rel} is not a PNG`);
  }
  if (buf.readUInt32BE(16) !== width || buf.readUInt32BE(20) !== height) {
    throw new Error(`${rel} must be ${width}x${height}`);
  }
}

console.log("Committed resyn.ch icon assets are present.");
