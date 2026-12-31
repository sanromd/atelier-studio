// Engine data. The engine (folk-dress-atelier, `dressgen.api`, spec in engine/docs/api.md) returns codes with
// values, never prose; `src/engine/adapt.ts` turns its answer into the app types below and renders every code
// through i18next (namespace "engine"). Units: cm, y down.

export type Pt = [number, number];
export type DesignId = "D1" | "D2" | "D3" | "D4";
/** What the pattern views draft: an example design, or the current project's own design (its spec). */
export type DesignChoice = DesignId | "project";
/** A chart height in cm, as a string ("110"). */
export type ChartSize = string;

// ---------------------------------------------------------------------------- engine answer (dressgen.api)

/** A text code with values. A value can be a number, a plain string, another text, or a list. */
export interface ApiText {
  code: string;
  values: Record<string, ApiValue>;
}
export type ApiValue = number | string | boolean | null | ApiText | ApiValue[];

export interface ApiNotch {
  id: string;
  kind: "single" | "double" | "triple" | "multiple";
  /** Arc lengths of the marks from the edge start (cm). */
  pos: number[];
  /** [x, y, nx, ny] per mark: position and unit normal. */
  marks: [number, number, number, number][];
  /** Id of the matching notch on the joined edge, or null. */
  mate: string | null;
}

export interface ApiEdge {
  name: string;
  label: ApiText;
  pts: Pt[];
  sa: number;
  fold: boolean;
  length: number;
  seam: string;
  notches: ApiNotch[];
}

export interface ApiCut {
  n: number;
  mirror: boolean;
  fold: boolean;
  bias: boolean;
  lining: number;
  interfacing: number;
  grain: "straight" | "bias";
  nap: "one_way" | "none";
  text: ApiText;
}

export interface ApiPiece {
  code: string;
  name: ApiText;
  garment: string;
  fabric: string;
  fabric_role: string;
  cut: ApiCut;
  note: ApiText | null;
  sa_summary: ApiText;
  bounds: [number, number, number, number];
  sewing: Pt[];
  cutting: Pt[];
  grain: [Pt, Pt] | null;
  grain_angle: number | null;
  edges: ApiEdge[];
  lines: { style: string; pts: Pt[] }[];
  /** button, buttonhole, hook, or dot (a padded embroidered dot); a buttonhole has its length and a dot its
   *  diameter (cm). */
  marks: { kind: string; x: number; y: number; length?: number; diameter?: number }[];
  labels: { text: ApiText; x: number; y: number; size: number }[];
}

export interface ApiStepSide {
  piece: string;
  edge: string;
  seam: string;
  sa: number;
  length: number;
}

/** One assembly step (engine docs/api.md, plan section 6). */
export interface ApiStep {
  n: number;
  id: string;
  /** Garment code, or null for a design step before cutting or after the garments. */
  garment: string | null;
  group: string;
  phase: number;
  text: ApiText;
  pieces: string[];
  joins: { a: ApiStepSide; b: ApiStepSide; notches: { id: string; kind: string; mate: string | null }[] }[];
  seam?: string | null;
  /** True when a figure helps this step. */
  figure: boolean;
}

export interface ApiTolerance {
  garment: string;
  measure: string;
  /** rss: root-sum-square against the ease (girths); worst: worst case against the margin (openings). */
  basis: "rss" | "worst";
  nominal_cm: number;
  required_cm: number;
  margin_cm: number;
  worst_cm: number;
  rss_cm: number;
  ok: boolean;
  terms: { step: string; count: number; each_cm: number }[];
  text: ApiText;
}

export interface FlatShape {
  garment: string;
  part: string;
  kind: "body" | "lace" | "seam" | "gather" | "fold" | "edge" | "button" | "hook" | string;
  pts: Pt[];
  closed: boolean;
}

/** Front flat of the outfit (cm, y down), for the live view. */
export interface Flat {
  view: string;
  bounds: [number, number, number, number];
  shapes: FlatShape[];
  /** Garment or component code -> fabric name. */
  fabrics: Record<string, string>;
}

// ---------------------------------------------------------------------------- spec (engine docs/spec.md)

export interface SpecComponent {
  slot: string;
  type: string;
  params?: Record<string, number | string>;
  code?: string;
  fabric?: string;
  name?: string;
}

export interface SpecGarment {
  code: string;
  kind: string;
  fabric: string;
  name?: string;
  components: SpecComponent[];
  /** Seam type per joint: "<piece number>.<edge>" -> seam type key. */
  seams?: Record<string, string>;
}

export interface Spec {
  spec: 1;
  id: string;
  title: string;
  length?: string;
  garments: SpecGarment[];
  fabrics?: [string, string][];
  placements?: string;
  before?: string[];
  after?: string[];
  notes?: { garment: string; group: string; phase: number }[];
}

export interface ApiParam {
  key: string;
  unit: string;
  default: number | string;
  label: ApiText;
  min?: number;
  max?: number;
  step?: number;
  choices?: { key: string; label: ApiText }[];
}

export interface ApiComponent {
  slot: string;
  type: string;
  kinds: string[];
  label: ApiText;
  params: ApiParam[];
  interfaces: string[];
  source: "golden" | "inferred";
  /** Slot -> types this component cannot be combined with. */
  excludes: Record<string, string[]>;
  /** Slot -> types this component needs (one of them). */
  needs: Record<string, string[]>;
}

/** The component catalogue (`components.json`, engine `api.components()`). */
export interface ApiComponents {
  spec: number;
  kinds: { key: string; label: ApiText; slots: { key: string; label: ApiText; required: boolean }[] }[];
  components: ApiComponent[];
  limits: Record<string, number>;
}

export interface ApiDraft {
  api: number;
  engine: string;
  design: { id: string; title: string; slug: string; countries: string[] };
  spec: Spec;
  size: string;
  equipment: Record<string, boolean>;
  measurements: Record<
    string,
    { value: number; source: MeasurementSource; required: boolean; label: ApiText; how: ApiText }
  >;
  warnings: ApiText[];
  checks: { ok: boolean; text: ApiText }[];
  seam_checks: { garment: string; ok: boolean; text: ApiText }[];
  flags: { severity: "warning" | "info"; text: ApiText }[];
  pieces: ApiPiece[];
  seams: {
    kind: string;
    a: { piece: string; edge: string; times: number }[];
    b: { piece: string; edge: string; times: number }[];
    reverse: boolean;
    length_a: number;
    length_b: number;
    /** cm of side a not sewn to side b (frill end allowances), and of side b the seam does not cover. */
    outside_a: number;
    outside_b: number;
    diff: number;
  }[];
  ease: {
    garment: string;
    location: string;
    measure: string;
    body_cm: number;
    ease_cm: number;
    finished_cm: number;
    ratio?: number;
    garment_text: ApiText;
    location_text: ApiText;
  }[];
  fabric: {
    fabric: string;
    width_cm: number;
    width_source: "user" | "guess";
    shrinkage_pct: number;
    length_cm: number;
    buy_m: number;
    contingency: number;
    gap_cm: number;
    frame_cm: number;
    pieces: { piece: string; layer: string; copies: number }[];
  }[];
  placements: {
    piece: string;
    key: string;
    kind: string;
    scale: number;
    fits: boolean;
    mirror: boolean;
    anchor: ApiText | null;
    repeat: ApiText | null;
    note: ApiText | null;
    transfer: boolean;
  }[];
  tolerances: ApiTolerance[];
  assembly: ApiStep[];
  assembly_checks: { ok: boolean; text: ApiText }[];
  flat: Flat;
  notions: string[];
}

export interface ApiError {
  api: number;
  error: ApiText;
  /** Every validation problem of a spec. */
  errors?: ApiText[];
}

export interface ApiMeta {
  api: number;
  engine: string;
  designs: { id: DesignId; title: string; countries: string[]; slug: string }[];
  measurements: { key: string; required: boolean; label: ApiText; how: ApiText; range: number[] }[];
  chart: {
    source: string;
    columns: string[];
    rows: Record<string, number[]>;
    /** Engine estimates of neck, upper arm, wrist, and head per chart height. */
    estimates: Record<string, Record<string, number>>;
  };
  sizes: string[];
  precomputed: string[];
  equipment: { key: string; default: boolean; label: ApiText }[];
  seam_types: { key: string; needs: string[]; min_sa_cm: number | null; fallbacks: string[]; name: ApiText }[];
  seam_finishes: { garment: ApiText; text: ApiText }[];
  engine_files: string[];
}

// ---------------------------------------------------------------------------- app types (texts rendered)

export type MeasurementSource = "user" | "size_table" | "estimate" | "default";

export interface Notch {
  id: string;
  kind: ApiNotch["kind"];
  marks: [number, number, number, number][];
  mate: string | null;
}

export interface Edge {
  name: string;
  label: string;
  pts: Pt[];
  /** Seam allowance in cm (0 on fold edges and on rectangles whose allowance is included). */
  sa: number;
  fold: boolean;
  length: number;
  /** Seam type key and its name. */
  seam: string;
  seamName: string;
  /** [x, y, nx, ny] of every notch mark: position and unit normal. */
  notches: [number, number, number, number][];
  notchGroups: Notch[];
}

export interface CutRecord {
  count: number;
  mirror: boolean;
  onFold: boolean;
  bias: boolean;
  lining: number;
  interfacing: number;
  nap: "one_way" | "none";
}

export interface Piece {
  code: string;
  name: string;
  garment: string;
  /** Cut instruction, rendered from the engine's code. */
  cut: string;
  cutRecord: CutRecord;
  fabric: string;
  note: string;
  /** Seam-allowance summary, rendered. */
  sa: string;
  /** Bounds of the cutting outline: [x0, y0, x1, y1]. */
  bounds: [number, number, number, number];
  /** Cutting outline (sewing line plus seam allowance). */
  outline: Pt[];
  /** Sewing outline. */
  sewing: Pt[];
  edges: Edge[];
  lines: { style: string; pts: Pt[] }[];
  grain: [Pt, Pt] | null;
  /** button, buttonhole, hook, or dot (a padded embroidered dot); a buttonhole has its length and a dot its
   *  diameter (cm). */
  marks: { kind: string; x: number; y: number; length?: number; diameter?: number }[];
  labels: { text: string; x: number; y: number; size: number }[];
}

export interface MeasurementUsed {
  label: string;
  how: string;
  value: number;
  source: MeasurementSource;
  required: boolean;
}

export interface Placement {
  piece: string;
  key: string;
  kind: string;
  scale: number;
  fits: boolean;
  anchor: string;
  repeat: string;
  note: string;
  transfer: boolean;
}

/** One assembly step, rendered. */
export interface Step {
  n: number;
  id: string;
  garment: string | null;
  group: string;
  text: string;
  pieces: string[];
  joins: ApiStep["joins"];
  seam: string | null;
  figure: boolean;
}

export interface ToleranceRow {
  garment: string;
  measure: string;
  basis: "rss" | "worst";
  margin: number;
  worst: number;
  rss: number;
  ok: boolean;
  text: string;
}

/** One drafted design, with every engine code rendered as text. */
export interface Draft {
  /** Example design id or the spec id (piece codes start with it). */
  design: string;
  title: string;
  countries: string[];
  size: string;
  measurements: Record<string, MeasurementUsed>;
  warnings: string[];
  checks: { ok: boolean; text: string }[];
  seamChecks: { garment: string; ok: boolean; text: string }[];
  assemblyChecks: { ok: boolean; text: string }[];
  tolerances: ToleranceRow[];
  flags: { severity: "warning" | "info"; text: string }[];
  pieces: Piece[];
  seams: ApiDraft["seams"];
  ease: { garment: string; location: string; body: number; ease: number; finished: number; ratio?: number }[];
  fabrics: {
    fabric: string;
    width_cm: number;
    width_source: "user" | "guess";
    shrinkage_pct: number;
    length_cm: number;
    buy_m: number;
  }[];
  placements: Placement[];
  assembly: Step[];
  flat: Flat;
  spec: Spec;
  notions: string[];
}

export interface MeasurementField {
  key: string;
  label: string;
  required: boolean;
  how: string;
  range: [number, number] | null;
}

export interface EngineMeta {
  designs: { id: DesignId; title: string; countries: string[] }[];
  /** Chart heights that load as precomputed JSON (no Pyodide). */
  sizes: ChartSize[];
  measurements: MeasurementField[];
  /** Every chart row (height -> measurement key -> cm), from the engine's size table, with the engine's
   *  estimates of neck, upper arm, wrist, and head. */
  standard: Record<string, Record<string, number>>;
  equipment: { key: string; default: boolean; label: string }[];
  seamFinishes: { garment: string; text: string }[];
  engine_files: string[];
}

/** Body measurements in cm, keyed as in `EngineMeta.measurements`. */
export type Measurements = Record<string, number>;

/** What to draft: an example design or a spec (engine docs/api.md, request). */
export interface DraftRequest {
  design?: DesignId;
  spec?: Spec;
  /** Chart height, or own measurements. */
  size?: string;
  measurements?: Measurements;
  equipment?: Record<string, boolean>;
  /** Fabric name -> width in cm. */
  fabrics?: Record<string, { width_cm: number }>;
  output?: "print" | "projector";
}

export interface Engine {
  /** Loads Pyodide, numpy, shapely, and the engine once. */
  ready(): Promise<void>;
  /** Engine answer (`dressgen.api.draft`). */
  draft(req: DraftRequest): Promise<ApiDraft | ApiError>;
  /** Embroidery transfer at 1:1 (SVG, mm). `size` is a chart height or the measurements. */
  transfer(key: string, scale: number, design: string, size: string | Measurements): Promise<string>;
}
