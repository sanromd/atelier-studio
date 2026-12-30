// Projector settings (plan section 7.2). Table lengths in cm; corners in screen pixels.
import type { Pt } from "../../engine/types";
import type { Place } from "../../pattern/geometry";

export interface GridResult {
  /** Where the 100 mm square was measured: centre, top-left, top-right, bottom-right, bottom-left. */
  name: GridSpot;
  measuredMm: number;
}
export type GridSpot = "centre" | "topLeft" | "topRight" | "bottomRight" | "bottomLeft";
export const GRID_SPOTS: GridSpot[] = ["centre", "topLeft", "topRight", "bottomRight", "bottomLeft"];
/** Allowed error of each projected 100 mm square, mm (CLAUDE.md). */
export const GRID_TOLERANCE_MM = 1;

export interface CutSession {
  /** Design and size this session belongs to. */
  key: string;
  selected: string[];
  positions: Record<string, Place>;
  cut: Record<string, number>;
  opened: string[];
  set: number;
  single: string | null;
  section: number;
}

export interface ProjectorSettings {
  /** Area the projector covers on the table, as the user measured it. */
  areaW: number;
  areaH: number;
  /** Screen positions of the area corners: top-left, top-right, bottom-right, bottom-left. */
  corners: Pt[] | null;
  /** Screen size the corners belong to, "w x h" in CSS pixels. */
  screen: string;
  /** Usable area inside the projection area: offset and size in cm. */
  usable: { x: number; y: number; w: number; h: number };
  grid: { date: string; usable: string; results: GridResult[] } | null;
  session: CutSession | null;
  lineWidth: number;
  rotateStep: number;
}

export const DEFAULT_PROJECTOR: ProjectorSettings = {
  areaW: 100,
  areaH: 60,
  corners: null,
  screen: "",
  usable: { x: 0, y: 0, w: 100, h: 60 },
  grid: null,
  session: null,
  lineWidth: 2,
  rotateStep: 1,
};

export function gridPasses(results: GridResult[]): boolean {
  return GRID_SPOTS.every((s) => {
    const r = results.find((x) => x.name === s);
    return !!r && Math.abs(r.measuredMm - 100) <= GRID_TOLERANCE_MM + 1e-9;
  });
}

/** Clamp the usable area into the projection area. */
export function clampUsable(u: ProjectorSettings["usable"], W: number, H: number): ProjectorSettings["usable"] {
  const w = Math.min(Math.max(u.w, 5), W);
  const h = Math.min(Math.max(u.h, 5), H);
  return { x: Math.min(Math.max(u.x, 0), W - w), y: Math.min(Math.max(u.y, 0), H - h), w, h };
}

/** Top-left corners (cm, table frame) of the 100 mm grid-test squares in the usable area. */
export function gridSpots(u: ProjectorSettings["usable"]): Record<GridSpot, Pt> {
  const s = 10;
  return {
    centre: [u.x + u.w / 2 - s / 2, u.y + u.h / 2 - s / 2],
    topLeft: [u.x, u.y],
    topRight: [u.x + u.w - s, u.y],
    bottomRight: [u.x + u.w - s, u.y + u.h - s],
    bottomLeft: [u.x, u.y + u.h - s],
  };
}
