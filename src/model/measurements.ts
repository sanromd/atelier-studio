// Body measurements are user inputs (plan section 5.5). A value from a size table or an estimate is a
// suggestion until the user confirms or replaces it. Units: cm.
import type { EngineMeta, Measurements } from "../engine/types";
import extras from "../data/engine-extras.json";

export type Source = "tape" | "table" | "interpolated" | "extrapolated" | "estimate";
export type Status = "confirmed" | "suggested";

export interface MeasureValue {
  value: number;
  source: Source;
  status: Status;
  /** ISO date (YYYY-MM-DD) of the value. */
  date: string;
}

export interface Snapshot {
  date: string;
  values: Measurements;
}

export interface Wearer {
  id: string;
  /** A label such as "Child A"; no child's name in shared files. */
  label: string;
  values: Record<string, MeasureValue>;
  /** Saved snapshots, newest last. */
  history: Snapshot[];
}

/** European children's sizes are named by height in cm, in 6 cm steps (EN 13402; recalled, medium). */
export const SIZE_STEPS = [104, 110, 116, 122, 128, 134, 140];
/** Inputs that are not body measurements: the engine computes them when empty, so they need no confirmation. */
export const DESIGN_INPUTS = new Set(["skirt_length"]);
/** Measurements not in the size charts: the engine estimates them from chest or height. */
export const DERIVED = new Set(["neck", "upper_arm", "wrist", "head"]);

export const today = (): string => new Date().toISOString().slice(0, 10);

/**
 * Suggested values for a body height: the chart row at a chart height (the engine's size table, 92 to 170 cm in
 * 6 cm steps), otherwise a linear interpolation between the two nearest chart heights, or an extrapolation from
 * the nearest two outside them.
 * Neck, upper arm, wrist, and head are always estimates.
 */
export function suggestForHeight(meta: EngineMeta, height: number): Record<string, MeasureValue> {
  const rows = Object.entries(meta.standard)
    .map(([, v]) => v)
    .sort((a, b) => a.height - b.height);
  const exact = rows.find((r) => Math.abs(r.height - height) < 1e-9);
  let lo = rows[0];
  let hi = rows[1];
  for (let i = 0; i < rows.length - 1; i++) {
    if (height >= rows[i].height) {
      lo = rows[i];
      hi = rows[i + 1];
    }
  }
  const outside = height < rows[0].height || height > rows[rows.length - 1].height;
  const t = (height - lo.height) / (hi.height - lo.height);
  const date = today();
  const out: Record<string, MeasureValue> = {};
  for (const f of meta.measurements) {
    const raw = exact ? exact[f.key] : lo[f.key] + t * (hi[f.key] - lo[f.key]);
    if (raw === undefined || Number.isNaN(raw)) continue;
    const source: Source = DERIVED.has(f.key)
      ? "estimate"
      : exact
        ? "table"
        : outside
          ? "extrapolated"
          : "interpolated";
    out[f.key] = { value: f.key === "height" ? height : Math.round(raw * 10) / 10, source, status: "suggested", date };
  }
  return out;
}

export type MeasureFlag =
  | { code: "measure.outOfRange"; key: string; value: number; lo: number; hi: number }
  | { code: "measure.waistOverChest" }
  | { code: "measure.hipUnderWaist" }
  | { code: "measure.backWaistUnusual" }
  | { code: "measure.bigChange"; key: string; value: number; last: number; date: string }
  | { code: "measure.missing"; key: string };

const RANGES = extras.ranges as unknown as Record<string, [number, number]>;

/**
 * Checks while the user types. Mirrors the engine's `sizes.check()` (tested against its output in
 * tests/unit/measurements.test.ts) plus the change check against the last saved values.
 */
export function checkMeasurements(m: Measurements, required: string[], last?: Snapshot): MeasureFlag[] {
  const flags: MeasureFlag[] = [];
  for (const k of required) if (!(m[k] > 0)) flags.push({ code: "measure.missing", key: k });
  for (const [k, [lo, hi]] of Object.entries(RANGES)) {
    const v = m[k];
    if (v && !(lo <= v && v <= hi)) flags.push({ code: "measure.outOfRange", key: k, value: v, lo, hi });
  }
  if (m.waist > m.chest + 2) flags.push({ code: "measure.waistOverChest" });
  if (m.hip < m.waist) flags.push({ code: "measure.hipUnderWaist" });
  if (m.back_waist && m.height && Math.abs(m.back_waist / m.height - 26.5 / 110) > 0.06)
    flags.push({ code: "measure.backWaistUnusual" });
  if (last) {
    for (const [k, v] of Object.entries(m)) {
      const old = last.values[k];
      if (old && v && Math.abs(v - old) > changeStep(k))
        flags.push({ code: "measure.bigChange", key: k, value: v, last: old, date: last.date });
    }
  }
  return flags;
}

/** Largest change from the last saved value before the app asks for a second look (inferred values). */
export function changeStep(key: string): number {
  if (key === "height") return 10;
  if (key === "shoulder") return 2;
  if (DERIVED.has(key)) return 3;
  return 6;
}

export function valuesOf(w: Wearer): Measurements {
  const m: Measurements = {};
  for (const [k, v] of Object.entries(w.values)) if (v.value > 0) m[k] = v.value;
  return m;
}

/** Keys used by the garment that are not confirmed. D1 to D4 use every field the engine takes. */
export function unconfirmed(w: Wearer, keys: string[]): string[] {
  return keys.filter((k) => w.values[k]?.status !== "confirmed");
}
