// First-load budget (plan section 4.2): at most 1 MB of JavaScript, gzipped, before Pyodide or any model.
// Counts the scripts and module preloads that dist/index.html loads; the engine worker and Pyodide load later.
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const dist = path.resolve(import.meta.dirname, "..", "dist");
const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const files = [...html.matchAll(/<(?:script[^>]+src|link[^>]+rel="modulepreload"[^>]+href)="([^"]+\.js)"/g)].map(
  (m) => m[1],
);
let total = 0;
for (const f of files) {
  const gz = gzipSync(fs.readFileSync(path.join(dist, f.replace(/^\//, "")))).length;
  total += gz;
  console.log(`  ${f}: ${(gz / 1024).toFixed(1)} KiB gzipped`);
}
const LIMIT = 1_000_000;
console.log(`first-load JavaScript: ${(total / 1e3).toFixed(1)} kB gzipped (limit ${LIMIT / 1e3} kB)`);
if (total > LIMIT) process.exit(1);
