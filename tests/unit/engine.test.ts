// The engine in the browser gives the same patterns as the Python engine (dressgen.api).
// - Chart sizes: the app serves the engine's precomputed JSON; CPython regenerates it exactly.
// - Own measurements: Pyodide (the worker's runtime) drafts within 0.1 mm of CPython.
// - Text: the app renders every engine text code to the same English as the engine does.
// The CPython part needs python3 with numpy and shapely; the Pyodide part needs the wheels that
// `npm run engine` downloads into public/pyodide. CI has both; each part is skipped when its input is missing.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { tt } from "../../src/i18n";
import { blankSpec } from "../../src/design/spec";
import type { ApiText } from "../../src/engine/types";
import { DATA, ROOT, apiDraft, apiMeta } from "./helpers";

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

function python(code: string, input: unknown): unknown {
  const prog = `import json, sys; sys.path.insert(0, ${JSON.stringify(ENGINE)})\n${code}`;
  return JSON.parse(
    execFileSync("python3", ["-c", prog], { input: JSON.stringify(input), encoding: "utf8", maxBuffer: 256 << 20 }),
  );
}

/** The engine's answer from CPython for one request. */
function cpython(design: string, m: string | Record<string, number>): unknown {
  const req = typeof m === "string" ? { design, size: m } : { design, measurements: m };
  return python("from dressgen import api; print(json.dumps(api.draft(json.load(sys.stdin))))", req);
}

function textsIn(o: unknown, out: ApiText[] = []): ApiText[] {
  if (Array.isArray(o)) o.forEach((x) => textsIn(x, out));
  else if (o && typeof o === "object") {
    if ("code" in o && "values" in o) out.push(o as ApiText);
    else Object.values(o).forEach((x) => textsIn(x, out));
  }
  return out;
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
    const list = (d: string) =>
      (fs.readdirSync(d, { recursive: true }) as string[])
        .filter((f) => f !== "strings_en.json" && fs.statSync(path.join(d, f)).isFile())
        .sort();
    const want = list(DATA);
    expect(list(path.join(PUB, "data"))).toEqual(want);
    for (const rel of want)
      expect(fs.readFileSync(path.join(PUB, "data", rel))).toEqual(fs.readFileSync(path.join(DATA, rel)));
  });
  it("cover every precomputed height for D1 to D4", () => {
    const heights = apiMeta().precomputed;
    expect(heights).toEqual(["104", "110", "116", "122", "128", "134", "140", "146", "152"]);
    for (const d of DESIGNS) for (const h of heights) expect(apiDraft(d, h).size).toBe(h);
  });
  it.skipIf(!hasCPython)("match a fresh CPython run of the engine", () => {
    // Same structure, codes, and text; numbers within 1e-9 cm (CPython builds can differ in the last bit).
    for (const d of DESIGNS)
      for (const s of ["110", "122", "152"])
        expect(
          maxDiff(cpython(d, s), JSON.parse(fs.readFileSync(path.join(DATA, `${d}_${s}.json`), "utf8"))),
        ).toBeLessThan(1e-9);
  });
});

describe("engine text codes", () => {
  const texts = [
    ...textsIn(apiMeta()),
    ...DESIGNS.flatMap((d) => ["104", "152"].flatMap((s) => textsIn(apiDraft(d, s)))),
  ];
  it("all have an English template in the engine namespace", () => {
    expect(texts.length).toBeGreaterThan(1000);
    expect(texts.filter((x) => tt(x) === x.code).map((x) => x.code)).toEqual([]);
  });
  it.skipIf(!hasCPython)("render to the same English as the engine", () => {
    const want = python(
      "from dressgen import api; print(json.dumps([api.render(t) for t in json.load(sys.stdin)]))",
      texts,
    ) as string[];
    const diff = texts.map((x, i) => [tt(x), want[i]]).filter(([a, b]) => a !== b);
    expect(diff).toEqual([]);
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
    for (const f of manifest.files) {
      if (f.includes("/")) py.FS.mkdirTree(`/home/pyodide/dressgen/${path.posix.dirname(f)}`);
      py.FS.writeFile(`/home/pyodide/dressgen/${f}`, fs.readFileSync(path.join(PUB, "engine", "dressgen", f), "utf8"));
    }
    py.runPython("import sys; sys.path.insert(0, '/home/pyodide'); import dressgen.api, dressgen.web");
    for (const d of DESIGNS) {
      py.globals.set("_r", JSON.stringify({ design: d, measurements: CUSTOM }));
      const out = JSON.parse(
        String(py.runPython(`import json, dressgen.api as A; json.dumps(A.draft(json.loads(_r)))`)),
      );
      const diff = maxDiff(out, cpython(d, CUSTOM));
      expect(diff).toBeLessThanOrEqual(0.01); // cm: 0.1 mm
    }
    // a spec from the Design view, at a chart size and with own equipment
    const req = { spec: blankSpec("P1", "Test", "cotton lawn"), size: "116", equipment: { overlocker: false } };
    py.globals.set("_r", JSON.stringify(req));
    const out = JSON.parse(String(py.runPython(`import json, dressgen.api as A; json.dumps(A.draft(json.loads(_r)))`)));
    expect(
      maxDiff(out, python("from dressgen import api; print(json.dumps(api.draft(json.load(sys.stdin))))", req)),
    ).toBeLessThanOrEqual(0.01);
  });
});
