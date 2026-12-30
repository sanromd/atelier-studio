// Chart sizes are precomputed by the engine (public/data, the dressgen.api format) and load without Pyodide.
import { adaptDraft, adaptMeta, seamNames } from "./adapt";
import type { ApiDraft, ApiMeta, ChartSize, DesignId, Draft, EngineMeta } from "./types";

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
