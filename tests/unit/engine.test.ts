// The engine in the browser gives the same patterns as the Python engine.
// - Chart sizes: the app serves the engine's precomputed JSON; CPython regenerates it exactly.
// - Own measurements: Pyodide (the worker's runtime) drafts within 0.1 mm of CPython.
// The CPython part needs python3 with numpy and shapely; the Pyodide part needs the wheels that
// `npm run engine` downloads into public/pyodide. CI has both; each part is skipped when its input is missing.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DATA, ROOT } from "./helpers";

const ENGINE = path.join(ROOT, "engine");
const PUB = path.join(ROOT, "public");
const DESIGNS = ["D1", "D2", "D3", "D4"];
const CUSTOM = {
  height: 116,
  chest: 62,
  waist: 57,
  hip: 66,
  back_waist: 28,
  arm: 40,
  shoulder: 9.6,
  outside_leg: 70,
  neck: 28,
  head: 51.5,
};

const hasCPython = (() => {
  try {
    execFileSync("python3", ["-c", "import numpy, shapely"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

function cpython(design: string, m: string | Record<string, number>): unknown {
  const code = `import json, sys; sys.path.insert(0, ${JSON.stringify(ENGINE)}); from dressgen import web; print(web.generate(${JSON.stringify(design)}, json.loads(${JSON.stringify(JSON.stringify(m))})))`;
  return JSON.parse(execFileSync("python3", ["-c", code], { encoding: "utf8", maxBuffer: 64 << 20 }));
}

/** Largest difference between numbers at the same place; throws when the structures differ. */
function maxDiff(a: unknown, b: unknown, at = ""): number {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b);
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) throw new Error(`length differs at ${at}`);
    return a.reduce((m: number, x, i) => Math.max(m, maxDiff(x, b[i], `${at}[${i}]`)), 0);
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a).sort();
    if (JSON.stringify(ka) !== JSON.stringify(Object.keys(b).sort())) throw new Error(`keys differ at ${at}`);
    return ka.reduce(
      (m, k) =>
        Math.max(m, maxDiff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}.${k}`)),
      0,
    );
  }
  if (a !== b) throw new Error(`value differs at ${at}: ${String(a)} != ${String(b)}`);
  return 0;
}

describe("chart sizes", () => {
  it("are served unchanged from the engine", () => {
    if (!fs.existsSync(path.join(PUB, "data"))) return; // `npm run engine` copies them
    for (const f of fs.readdirSync(DATA))
      expect(fs.readFileSync(path.join(PUB, "data", f))).toEqual(fs.readFileSync(path.join(DATA, f)));
  });
  it.skipIf(!hasCPython)("match a fresh CPython run of the engine exactly", () => {
    for (const d of DESIGNS)
      for (const s of ["110", "122", "152"])
        expect(cpython(d, s)).toEqual(JSON.parse(fs.readFileSync(path.join(DATA, `${d}_${s}.json`), "utf8")));
  });
});

const lock = fs.existsSync(path.join(PUB, "pyodide", "pyodide-lock.json"))
  ? (JSON.parse(fs.readFileSync(path.join(PUB, "pyodide", "pyodide-lock.json"), "utf8")) as {
      packages: Record<string, { file_name: string }>;
    })
  : null;
const hasWheels =
  !!lock && ["numpy", "shapely"].every((p) => fs.existsSync(path.join(PUB, "pyodide", lock.packages[p].file_name)));

describe.skipIf(!hasWheels || !hasCPython)("Pyodide engine (the worker's runtime)", () => {
  it("drafts own measurements within 0.1 mm of CPython for D1 to D4", async () => {
    const { loadPyodide } = await import("pyodide");
    const py = await loadPyodide({
      indexURL: path.join(ROOT, "node_modules", "pyodide") + "/",
      packageBaseUrl: path.join(PUB, "pyodide") + "/",
    });
    await py.loadPackage(["numpy", "shapely"]);
    const manifest = JSON.parse(fs.readFileSync(path.join(PUB, "engine", "manifest.json"), "utf8")) as {
      files: string[];
    };
    py.FS.mkdirTree("/home/pyodide/dressgen");
    for (const f of manifest.files)
      py.FS.writeFile(`/home/pyodide/dressgen/${f}`, fs.readFileSync(path.join(PUB, "engine", "dressgen", f), "utf8"));
    py.runPython("import sys; sys.path.insert(0, '/home/pyodide'); import dressgen.web");
    for (const d of DESIGNS) {
      py.globals.set("_m", JSON.stringify(CUSTOM));
      const out = JSON.parse(
        String(py.runPython(`import json, dressgen.web as W; W.generate(${JSON.stringify(d)}, json.loads(_m))`)),
      );
      const diff = maxDiff(out, cpython(d, CUSTOM));
      expect(diff).toBeLessThanOrEqual(0.01); // cm: 0.1 mm
    }
  });
});
