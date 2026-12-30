// Chart sizes are precomputed by the engine (public/data) and load without Pyodide.
import type { ChartSize, DesignId, EngineDraft, EngineMeta } from "./types";

const base = import.meta.env.BASE_URL;
let metaPromise: Promise<EngineMeta> | null = null;

export function loadMeta(): Promise<EngineMeta> {
  metaPromise ??= fetch(`${base}data/meta.json`).then((r) => {
    if (!r.ok) throw new Error("meta.json not found");
    return r.json() as Promise<EngineMeta>;
  });
  return metaPromise;
}

export async function loadChartDraft(design: DesignId, size: ChartSize): Promise<EngineDraft> {
  const r = await fetch(`${base}data/${design}_${size}.json`);
  if (!r.ok) throw new Error(`chart data missing: ${design} ${size}`);
  return (await r.json()) as EngineDraft;
}
