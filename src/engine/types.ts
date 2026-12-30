// Engine data as the folk-dress-atelier web JSON gives it today (engine/dressgen/web.py, commit in
// public/engine/manifest.json). Units: cm, y down. Engine work E1 replaces the English strings with codes
// and adds structured cut records, notch kinds, seam types, an ease table, and the measurement report.

export type Pt = [number, number];
export type DesignId = "D1" | "D2" | "D3" | "D4";
export type ChartSize = "110" | "122" | "152";

export interface Edge {
  name: string;
  pts: Pt[];
  /** Seam allowance in cm (0 on fold edges). */
  sa: number;
  fold: boolean;
  /** [x, y, nx, ny]: notch position and unit normal. */
  notches: [number, number, number, number][];
}

export interface Piece {
  code: string;
  name: string;
  /** Cut instruction as English text, for example "Cut 2 (mirror)". */
  cut: string;
  fabric: string;
  note: string;
  /** Seam-allowance summary text. */
  sa: string;
  /** Bounds of the cutting outline: [x0, y0, x1, y1]. */
  bounds: [number, number, number, number];
  /** Cutting outline (sewing line plus seam allowance). */
  outline: Pt[];
  /** Sewing line, edge by edge. */
  edges: Edge[];
  lines: { style: string; pts: Pt[] }[];
  grain: [Pt, Pt] | null;
  marks: { kind: string; x: number; y: number }[];
  labels: { text: string; x: number; y: number; size: number }[];
}

export interface MeasurementUsed {
  label: string;
  value: number;
  measured: boolean;
  source: string;
  how: string;
}

export interface Placement {
  piece: string;
  key: string;
  kind: string;
  scale: number;
  fits: boolean;
  anchor: string;
  repeat: string;
  transfer: boolean;
}

/** One drafted design: the engine's `web.generate()` output. */
export interface EngineDraft {
  design: DesignId;
  title: string;
  slug: string;
  countries: string[];
  size: string;
  measurements: Record<string, MeasurementUsed>;
  warnings: string[];
  checks: { ok: boolean; text: string }[];
  pieces: Piece[];
  placements: Placement[];
  fabrics: { fabric: string; width_cm: number; length_cm: number; buy_m: number }[];
  notions: string[];
}

export interface MeasurementField {
  key: string;
  label: string;
  required: boolean;
  how: string;
}

export interface EngineMeta {
  designs: { id: DesignId; title: string; countries: string[] }[];
  sizes: ChartSize[];
  measurements: MeasurementField[];
  standard: Record<ChartSize, Record<string, number>>;
  engine_files: string[];
}

/** Body measurements in cm, keyed as in `EngineMeta.measurements`. */
export type Measurements = Record<string, number>;

/** What to draft. Phase 2 adds component specs; until then a garment is one of the example designs. */
export interface GarmentSpec {
  design: DesignId;
}

export interface Engine {
  /** Loads Pyodide, numpy, shapely, and the engine once. */
  ready(): Promise<void>;
  draft(spec: GarmentSpec, m: Measurements): Promise<EngineDraft>;
  /** Embroidery transfer at 1:1 (SVG, mm). */
  transfer(key: string, scale: number, spec: GarmentSpec, m: Measurements): Promise<string>;
}
