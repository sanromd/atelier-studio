// Design project, schema version 2 (plan section 4.6). Units: board positions in screen pixels at zoom 1;
// region points as fractions (0 to 1) of the image width and height, so they do not depend on the display size.
import type { DesignId, Pt, Spec } from "../engine/types";
import { isSpec } from "../design/spec";

export const SCHEMA_VERSION = 2;

export type Freedom = "strict" | "guided" | "open";
export const FREEDOMS: Freedom[] = ["strict", "guided", "open"];

export type ItemKind = "photo" | "sketch" | "swatch" | "text";
export const IMAGE_KINDS: ItemKind[] = ["photo", "sketch", "swatch"];

export type ElementType =
  "neckline" | "collar" | "sleeve" | "bodice" | "waist" | "skirt" | "hem" | "trim" | "motif" | "colour";
export const ELEMENT_TYPES: ElementType[] = [
  "neckline",
  "collar",
  "sleeve",
  "bodice",
  "waist",
  "skirt",
  "hem",
  "trim",
  "motif",
  "colour",
];

/** Source tag of a brief line: [client] binds; [proposal] binds only after the user confirms it. */
export type Tag = "client" | "proposal";

export interface Region {
  id: string;
  /** Number shown on the board and in brief.md ("region 3"); unique within the image. */
  n: number;
  shape: "polygon" | "freehand";
  /** Closed outline, fractions of the image size. */
  points: Pt[];
  /** Freehand input points (fractions), for redrawing the stroke. Empty for a polygon. */
  stroke: Pt[];
  elementType: ElementType;
  note: string;
  source: "user" | "segmenter" | "labeller" | "claude";
  /** Model confidence 0 to 1; null for a region the user drew. */
  confidence: number | null;
  status: "proposed" | "confirmed";
  /** Mean colour inside the region (element type colour). */
  colour: string | null;
  /** Motif width at the base size in mm (element type motif); needed by the engine's tracing. */
  widthMm: number | null;
}

export interface ImageRef {
  /** Key of the image blob in the image store. */
  id: string;
  mime: string;
  /** Pixel size of the original image. */
  width: number;
  height: number;
  /** File name as the user gave it. */
  name: string;
}

export interface BoardItem {
  id: string;
  kind: ItemKind;
  tag: Tag;
  x: number;
  y: number;
  w: number;
  h: number;
  note: string;
  /** Text of a text item. */
  text: string;
  image: ImageRef | null;
  regions: Region[];
}

export type SwatchSource = "preset" | "wheel" | "sampled" | "region" | "brief" | "user";
export interface Swatch {
  id: string;
  name: string;
  hex: string;
  /** Where the colour goes, e.g. "skirt". */
  role: string;
  source: SwatchSource;
  status: "proposed" | "confirmed";
}

/** A brief.md line that the board does not hold (occasion, traditions, must keep, ...), kept as written. */
export interface BriefLine {
  id: string;
  section: string;
  tag: string;
  key: string;
  value: string;
}

export interface Project {
  schema: typeof SCHEMA_VERSION;
  id: string;
  title: string;
  created: string;
  modified: string;
  freedom: Freedom;
  /** Wearer profile (measurements) used for the brief's Wearer section. */
  wearerId: string | null;
  /** Example design the project starts from, if any. */
  design: DesignId | null;
  items: BoardItem[];
  palette: Swatch[];
  briefLines: BriefLine[];
  /** The project's own design (engine spec, docs/spec.md in the engine), or null before the Design view makes one. */
  spec: Spec | null;
  /** Equipment the maker has (engine equipment keys); null means the engine's default (machine, overlocker, hand). */
  equipment: Record<string, boolean> | null;
  /** Fabric name -> width in cm, as the user measured it. A fabric without a width is guessed and flagged. */
  fabricWidths: Record<string, number>;
}

export const newId = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
    : Math.random().toString(36).slice(2, 14);

export const now = (): string => new Date().toISOString();

export function newProject(title: string): Project {
  const t = now();
  return {
    schema: SCHEMA_VERSION,
    id: newId(),
    title,
    created: t,
    modified: t,
    freedom: "guided",
    wearerId: null,
    design: null,
    items: [],
    palette: [],
    briefLines: [],
    spec: null,
    equipment: null,
    fabricWidths: {},
  };
}

/** Bring a saved or imported project to the current schema. Schema 1 had no spec, equipment, or fabric widths. */
export function migrateProject(p: Project): Project {
  if ((p.schema as number) === SCHEMA_VERSION) return p;
  return { ...p, schema: SCHEMA_VERSION, spec: null, equipment: null, fabricWidths: {} };
}

export function newItem(kind: ItemKind, x: number, y: number, image: ImageRef | null = null): BoardItem {
  const w = image ? 240 : 200;
  const h = image ? Math.round((240 * image.height) / Math.max(1, image.width)) : 100;
  return { id: newId(), kind, tag: "client", x, y, w, h, note: "", text: "", image, regions: [] };
}

export function newRegion(n: number, shape: Region["shape"], points: Pt[], stroke: Pt[] = []): Region {
  return {
    id: newId(),
    n,
    shape,
    points,
    stroke,
    elementType: "bodice",
    note: "",
    source: "user",
    confidence: null,
    status: "confirmed",
    colour: null,
    widthMm: null,
  };
}

export const nextRegionNumber = (item: BoardItem): number => item.regions.reduce((m, r) => Math.max(m, r.n), 0) + 1;

/** "A dress for the parade" -> "a-dress-for-the-parade"; never empty. */
export function slugify(title: string): string {
  const s = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return s || "project";
}

// ------------------------------------------------------------------ validation of an imported project.json
const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isPt = (v: unknown): boolean => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]);
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => isStr(v) && list.includes(v as T);

/** Problems with a project read from a file, as i18n codes; empty when the project is valid. */
export function validateProject(p: unknown): string[] {
  const out: string[] = [];
  if (!p || typeof p !== "object") return ["import.notProject"];
  const q = p as Record<string, unknown>;
  if (q.schema !== 1 && q.schema !== SCHEMA_VERSION) return ["import.schema"];
  for (const k of ["id", "title", "created", "modified"]) if (!isStr(q[k])) out.push(`import.field:${k}`);
  if (!oneOf(q.freedom, FREEDOMS)) out.push("import.field:freedom");
  if (!Array.isArray(q.items) || !Array.isArray(q.palette) || !Array.isArray(q.briefLines))
    return [...out, "import.field:lists"];
  for (const it of q.items as Record<string, unknown>[]) {
    if (!oneOf(it.kind, ["photo", "sketch", "swatch", "text"] as const) || !isStr(it.id)) out.push("import.field:item");
    if (it.kind !== "text" && !(it.image && isStr((it.image as Record<string, unknown>).id)))
      out.push("import.field:image");
    for (const r of (it.regions as Record<string, unknown>[]) ?? []) {
      if (!Array.isArray(r.points) || r.points.length < 3 || !r.points.every(isPt)) out.push("import.field:region");
      if (!oneOf(r.elementType, ELEMENT_TYPES)) out.push("import.field:elementType");
    }
  }
  for (const s of q.palette as Record<string, unknown>[])
    if (!isStr(s.hex) || !/^#[0-9a-f]{6}$/.test(s.hex)) out.push("import.field:swatch");
  if (q.schema === SCHEMA_VERSION) {
    if (q.spec !== null && !isSpec(q.spec)) out.push("import.field:spec");
    if (q.equipment !== null && (typeof q.equipment !== "object" || Array.isArray(q.equipment)))
      out.push("import.field:equipment");
    const w = q.fabricWidths as Record<string, unknown> | undefined;
    if (!w || typeof w !== "object" || !Object.values(w).every(isNum)) out.push("import.field:fabricWidths");
  }
  return out;
}
