// The draft shown now: an example design or the project's own design, for a chart size or a wearer.
// An example design at a chart size with the default equipment and no fabric widths loads as precomputed JSON;
// everything else is drafted by the engine in the worker.
import { useEffect, useState } from "react";
import { adaptDraft } from "../engine/adapt";
import { loadChartDraft, loadSeamNames } from "../engine/charts";
import { pyodideEngine } from "../engine/pyodideEngine";
import type { DesignChoice, Draft, DraftRequest, EngineMeta, Measurements, Spec } from "../engine/types";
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

/** What the current project adds to every draft: its design, equipment, and fabric widths. */
export interface ProjectInput {
  spec: Spec | null;
  equipment: Record<string, boolean> | null;
  fabricWidths: Record<string, number>;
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

/** The engine request for a design choice, a size (chart height or measurements), and the project's inputs. */
export function draftRequest(
  design: DesignChoice,
  size: string | Measurements,
  project: ProjectInput | null,
): DraftRequest | null {
  const req: DraftRequest = typeof size === "string" ? { size } : { measurements: size };
  if (design === "project") {
    if (!project?.spec) return null;
    req.spec = project.spec;
  } else req.design = design;
  if (project?.equipment) req.equipment = project.equipment;
  const widths = Object.entries(project?.fabricWidths ?? {}).filter(([, w]) => w > 0);
  if (widths.length) req.fabrics = Object.fromEntries(widths.map(([f, w]) => [f, { width_cm: w }]));
  return req;
}

/** True when the precomputed JSON answers the request (an example design at a chart size, default inputs). */
export function precomputed(req: DraftRequest): boolean {
  return !!req.design && !!req.size && !req.equipment && !req.fabrics;
}

const cache = new Map<string, Draft>();

/** Draft in the engine worker; an engine error code becomes an Error with its text. */
export async function draftInWorker(req: DraftRequest): Promise<Draft> {
  const [r, seams] = await Promise.all([pyodideEngine.draft(req), loadSeamNames()]);
  if ("error" in r) throw new Error((r.errors ?? [r.error]).map(tt).join(" "));
  return adaptDraft(r, seams);
}

export function useDraft(
  meta: EngineMeta | null,
  design: DesignChoice,
  size: SizeChoice,
  wearers: Wearer[],
  project: ProjectInput | null,
): DraftState {
  const wearer = size.kind === "wearer" ? wearers.find((w) => w.id === size.wearerId) : undefined;
  const input = wearer && meta ? engineInput(wearer, meta) : null;
  const req =
    size.kind === "chart"
      ? draftRequest(design, size.size, project)
      : input
        ? draftRequest(design, input.m, project)
        : null;
  const key = JSON.stringify(req);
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
    if (missing || !req) return;
    let live = true;
    const hit = cache.get(key);
    const job =
      hit !== undefined
        ? Promise.resolve(hit)
        : precomputed(req)
          ? loadChartDraft(req.design!, req.size!)
          : draftInWorker(req);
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
    // `key` is the whole request: design or spec, size or measurements, equipment, and fabric widths
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, missing]);

  if (missing) return { draft: null, busy: null, error: `missing:${missing}`, unconfirmed };
  if (!req) return { draft: null, busy: null, error: design === "project" ? "noSpec" : null, unconfirmed };
  if (result.key !== key)
    return { draft: null, busy: precomputed(req) ? "loading" : "drafting", error: null, unconfirmed };
  return { draft: result.draft, busy: null, error: result.error, unconfirmed };
}
