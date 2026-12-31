// Chart sizes are precomputed by the engine (public/data, the dressgen.api format) and load without Pyodide.
import { adaptDraft, adaptMeta, seamNames } from "./adapt";
import type { ApiComponents, ApiDraft, ApiMeta, ChartSize, DesignId, Draft, EngineMeta, Spec } from "./types";

const base = import.meta.env.BASE_URL;
let metaPromise: Promise<{ raw: ApiMeta; meta: EngineMeta; seams: Record<string, string> }> | null = null;

function loadAll() {
  metaPromise ??= fetch(`${base}data/meta.json`).then(async (r) => {
    if (!r.ok) throw new Error("meta.json not found");
    const raw = (await r.json()) as ApiMeta;
    return { raw, meta: adaptMeta(raw), seams: seamNames(raw) };
  });
  return metaPromise;
}

export async function loadMeta(): Promise<EngineMeta> {
  return (await loadAll()).meta;
}

/** Seam type key -> name. */
export async function loadSeamNames(): Promise<Record<string, string>> {
  return (await loadAll()).seams;
}

export async function loadChartDraft(design: DesignId, size: ChartSize): Promise<Draft> {
  const r = await fetch(`${base}data/${design}_${size}.json`);
  if (!r.ok) throw new Error(`chart data missing: ${design} ${size}`);
  return adaptDraft((await r.json()) as ApiDraft, await loadSeamNames());
}

let componentsPromise: Promise<ApiComponents> | null = null;

/** The component catalogue (garment kinds, slots, components, parameters, and ranges). */
export function loadComponents(): Promise<ApiComponents> {
  componentsPromise ??= fetch(`${base}data/components.json`).then(async (r) => {
    if (!r.ok) throw new Error("components.json not found");
    return (await r.json()) as ApiComponents;
  });
  return componentsPromise;
}

/** The spec of an example design, read from its precomputed draft (any size has the same spec). */
export async function loadExampleSpec(design: DesignId): Promise<Spec> {
  const r = await fetch(`${base}data/${design}_110.json`);
  if (!r.ok) throw new Error(`chart data missing: ${design} 110`);
  return ((await r.json()) as ApiDraft).spec;
}
