/// <reference lib="webworker" />
// Pyodide engine worker: runs the folk-dress-atelier Python engine (dressgen) in the browser.
// Created once by src/engine/pyodideEngine.ts; never create it inside a React component.
import * as Comlink from "comlink";
import type { ApiDraft, ApiError, DraftRequest, Measurements } from "./types";

interface PyodideLike {
  loadPackage(names: string[]): Promise<unknown>;
  runPython(code: string): unknown;
  globals: { set(name: string, value: unknown): void };
  FS: { mkdirTree(path: string): void; writeFile(path: string, data: string): void };
}

// Files are served from this site (see tools/build-engine.mjs); `base` is the site root.
const base = new URL(import.meta.env.BASE_URL, self.location.origin).href;
let loading: Promise<PyodideLike> | null = null;

async function load(): Promise<PyodideLike> {
  const mod = (await import(/* @vite-ignore */ `${base}pyodide/pyodide.mjs`)) as {
    loadPyodide(opts: { indexURL: string }): Promise<PyodideLike>;
  };
  const py = await mod.loadPyodide({ indexURL: `${base}pyodide/` });
  await py.loadPackage(["numpy", "shapely"]);
  // loadPackage only warns when a wheel is missing; fail here with a clear message instead
  try {
    py.runPython("import numpy, shapely");
  } catch {
    throw new Error("numpy or shapely did not load (public/pyodide is missing its wheels: run `npm run engine`)");
  }
  const manifest = (await (await fetch(`${base}engine/manifest.json`)).json()) as { files: string[] };
  py.FS.mkdirTree("/home/pyodide/dressgen");
  for (const f of manifest.files) {
    const r = await fetch(`${base}engine/dressgen/${f}`);
    if (!r.ok) throw new Error(`engine file missing: ${f}`);
    const dir = f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "";
    if (dir) py.FS.mkdirTree(`/home/pyodide/dressgen/${dir}`); // specs/ holds the example specs
    py.FS.writeFile(`/home/pyodide/dressgen/${f}`, await r.text());
  }
  py.runPython("import sys; sys.path.insert(0, '/home/pyodide'); import dressgen.api, dressgen.web");
  return py;
}

function engine(): Promise<PyodideLike> {
  if (!loading) {
    loading = load();
    loading.catch(() => (loading = null)); // a failed load can be retried
  }
  return loading;
}

async function call(expr: string, args: unknown): Promise<string> {
  const py = await engine();
  py.globals.set("_args", JSON.stringify(args));
  return String(py.runPython(`import json, dressgen.api as A, dressgen.web as W\n_a = json.loads(_args)\n${expr}`));
}

const api = {
  async ready(): Promise<void> {
    await engine();
  },
  async draft(req: DraftRequest): Promise<ApiDraft | ApiError> {
    return JSON.parse(await call("json.dumps(A.draft(_a))", req)) as ApiDraft | ApiError;
  },
  async transfer(key: string, scale: number, design: string, size: string | Measurements): Promise<string> {
    return call("W.transfer(_a['key'], _a['scale'], _a['did'], _a['m'])", { key, scale, did: design, m: size });
  },
};

export type WorkerApi = typeof api;
Comlink.expose(api);
