// The draft shown now: a chart size (precomputed JSON) or a wearer's measurements (drafted by the engine).
import { useEffect, useState } from "react";
import { adaptDraft } from "../engine/adapt";
import { loadChartDraft, loadSeamNames } from "../engine/charts";
import { pyodideEngine } from "../engine/pyodideEngine";
import type { DesignId, Draft, EngineMeta, GarmentSpec, Measurements } from "../engine/types";
import { tt } from "../i18n";
import { DERIVED, DESIGN_INPUTS, type Wearer } from "../model/measurements";
import type { SizeChoice } from "./store";

export interface DraftState {
  draft: Draft | null;
  busy: "loading" | "drafting" | null;
  error: string | null;
  /** Keys the garment uses that the user has not confirmed (empty for a chart size). */
  unconfirmed: string[];
}

/** Measurements sent to the engine: required values as entered (suggested ones too, for a preview);
 *  optional ones only when confirmed, so the engine marks its own estimate as an estimate. */
export function engineInput(w: Wearer, meta: EngineMeta): { m: Measurements; missing: string[] } {
  const m: Measurements = {};
  const missing: string[] = [];
  for (const f of meta.measurements) {
    const v = w.values[f.key];
    if (f.required) {
      if (v && v.value > 0) m[f.key] = v.value;
      else missing.push(f.key);
    } else if (v && v.value > 0 && (v.status === "confirmed" || !DERIVED.has(f.key))) m[f.key] = v.value;
  }
  return { m, missing };
}

const cache = new Map<string, Draft>();

/** Draft own measurements in the engine worker; an engine error code becomes an Error with its text. */
async function draftOwn(spec: GarmentSpec, m: Measurements): Promise<Draft> {
  const [r, seams] = await Promise.all([pyodideEngine.draft(spec, m), loadSeamNames()]);
  if ("error" in r) throw new Error(tt(r.error));
  return adaptDraft(r, seams);
}

export function useDraft(meta: EngineMeta | null, design: DesignId, size: SizeChoice, wearers: Wearer[]): DraftState {
  const wearer = size.kind === "wearer" ? wearers.find((w) => w.id === size.wearerId) : undefined;
  const input = wearer && meta ? engineInput(wearer, meta) : null;
  const key = size.kind === "chart" ? `${design}:${size.size}` : `${design}:${JSON.stringify(input?.m)}`;
  const missing = input?.missing.join(",") ?? "";
  const [result, setResult] = useState<{ key: string; draft: Draft | null; error: string | null }>({
    key: "",
    draft: null,
    error: null,
  });
  const unconfirmed =
    wearer && meta
      ? meta.measurements
          .map((f) => f.key)
          .filter((k) => !DESIGN_INPUTS.has(k) && wearer.values[k]?.status !== "confirmed")
      : [];

  useEffect(() => {
    if (missing || (size.kind === "wearer" && !input)) return;
    let live = true;
    const hit = cache.get(key);
    const job =
      hit !== undefined
        ? Promise.resolve(hit)
        : size.kind === "chart"
          ? loadChartDraft(design, size.size)
          : draftOwn({ design }, input!.m);
    job.then(
      (draft) => {
        cache.set(key, draft);
        if (live) setResult({ key, draft, error: null });
      },
      (e: unknown) => live && setResult({ key, draft: null, error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      live = false;
    };
    // `key` covers the design, the size, and the measurement values
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, missing]);

  if (missing) return { draft: null, busy: null, error: `missing:${missing}`, unconfirmed };
  if (result.key !== key)
    return { draft: null, busy: size.kind === "chart" ? "loading" : "drafting", error: null, unconfirmed };
  return { draft: result.draft, busy: null, error: result.error, unconfirmed };
}
