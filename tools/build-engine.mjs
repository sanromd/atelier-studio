// Copy the engine into public/ so the app can serve it from its own site (plan section 10.1, task 1).
//
//   public/data/            everything under engine/data/api except strings_en.json (imported from the
//                           submodule): precomputed chart sizes, meta.json, pack/, and schema/
//   public/engine/dressgen/ every dressgen/*.py plus the extra files meta.json lists (specs/*.json)
//   public/engine/manifest.json  engine commit and file list
//   public/pyodide/         Pyodide core (npm package) and the numpy and shapely wheels (+ dependencies)
//
// The wheels are not in the npm package. They are downloaded from the Pyodide CDN for the exact version
// in package-lock.json and checked against the SHA-256 in pyodide-lock.json, then cached in .cache/wheels.
// Flags: --no-wheels skips the wheels (pattern views work; drafting own measurements does not).
//        PYODIDE_WHEEL_BASE=<url> fetches the wheels from another copy of the same release.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const engineDir = path.join(root, "engine");
const pub = path.join(root, "public");
const PACKAGES = ["numpy", "shapely"];
const CORE = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];

function fail(msg) {
  console.error(`build-engine: ${msg}`);
  process.exit(1);
}
function copy(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

// ---- engine files and chart data
const dataSrc = path.join(engineDir, "data", "api");
if (!fs.existsSync(path.join(dataSrc, "meta.json")))
  fail("engine/data/api/meta.json not found. Run `git submodule update --init` first.");
fs.rmSync(path.join(pub, "data"), { recursive: true, force: true });
fs.rmSync(path.join(pub, "engine"), { recursive: true, force: true });
for (const f of fs.readdirSync(dataSrc, { recursive: true })) {
  const rel = String(f);
  if (rel === "strings_en.json") continue;
  if (fs.statSync(path.join(dataSrc, rel)).isFile()) copy(path.join(dataSrc, rel), path.join(pub, "data", rel));
}
const meta = JSON.parse(fs.readFileSync(path.join(dataSrc, "meta.json"), "utf8"));
// Copy every dressgen module, not only the ones meta.json lists: a new module
// (notions.py in engine 8555a1e) must not break the browser engine's imports.
const engineFiles = [
  ...new Set([
    ...meta.engine_files,
    ...fs.readdirSync(path.join(engineDir, "dressgen")).filter((f) => f.endsWith(".py")),
  ]),
];
for (const f of engineFiles) copy(path.join(engineDir, "dressgen", f), path.join(pub, "engine", "dressgen", f));
let commit = "unknown";
try {
  commit = execFileSync("git", ["-C", engineDir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
} catch {
  /* no git metadata: keep "unknown" */
}
fs.writeFileSync(
  path.join(pub, "engine", "manifest.json"),
  JSON.stringify({ commit, files: engineFiles, packages: PACKAGES }, null, 1),
);

// ---- Pyodide core
const pyo = path.join(root, "node_modules", "pyodide");
const version = JSON.parse(fs.readFileSync(path.join(pyo, "package.json"), "utf8")).version;
const outPy = path.join(pub, "pyodide");
fs.mkdirSync(outPy, { recursive: true });
for (const f of CORE) copy(path.join(pyo, f), path.join(outPy, f));

// ---- wheels for numpy and shapely and their dependencies
const lock = JSON.parse(fs.readFileSync(path.join(pyo, "pyodide-lock.json"), "utf8"));
const need = new Set();
const walk = (name) => {
  if (need.has(name)) return;
  const p = lock.packages[name];
  if (!p) fail(`package ${name} is not in pyodide-lock.json ${version}`);
  need.add(name);
  (p.depends || []).forEach(walk);
};
PACKAGES.forEach(walk);
const missing = [];
if (!args.has("--no-wheels")) {
  const base = (process.env.PYODIDE_WHEEL_BASE || `https://cdn.jsdelivr.net/pyodide/v${version}/full/`).replace(
    /\/?$/,
    "/",
  );
  const cache = path.join(root, ".cache", "wheels", version);
  fs.mkdirSync(cache, { recursive: true });
  for (const name of need) {
    const { file_name: file, sha256: want } = lock.packages[name];
    const cached = path.join(cache, file);
    let buf = fs.existsSync(cached) ? fs.readFileSync(cached) : null;
    if (!buf || sha256(buf) !== want) {
      try {
        const r = await fetch(base + file);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        buf = Buffer.from(await r.arrayBuffer());
      } catch (e) {
        missing.push(`${file} (${e.message})`);
        continue;
      }
      if (sha256(buf) !== want) fail(`${file}: SHA-256 does not match pyodide-lock.json`);
      fs.writeFileSync(cached, buf);
    }
    copy(cached, path.join(outPy, file));
  }
}
const size = (d) => fs.readdirSync(d).reduce((s, f) => s + fs.statSync(path.join(d, f)).size, 0);
console.log(
  `build-engine: engine ${commit.slice(0, 7)}, ${engineFiles.length} files; Pyodide ${version}; ` +
    `public/pyodide ${(size(outPy) / 1e6).toFixed(1)} MB; packages ${[...need].join(", ")}` +
    (args.has("--no-wheels") ? " (wheels skipped)" : ""),
);
if (missing.length) fail(`could not download: ${missing.join("; ")}. Use --no-wheels to build without them.`);
