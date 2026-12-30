// Pieces on the cutting table: opened fold pieces, sets that fit the usable area, and sections of a piece
// larger than the area. Units: cm, table frame (origin at the top-left mark of the projection area).
import type { Piece, Pt } from "../../engine/types";
import { type Box, bounds, placedBounds, reflect } from "../../pattern/geometry";
import { nestSheets, type Sheet } from "../print/layout";

const onLine = (p: Pt, a: Pt, b: Pt, tol = 1e-3): boolean => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / Math.hypot(dx, dy) < tol;
};

/** The fold line of a piece: the first fold edge, as its two end points. */
export function foldLine(p: Piece): [Pt, Pt] | null {
  const e = p.edges.find((x) => x.fold && x.pts.length >= 2);
  return e ? [e.pts[0], e.pts[e.pts.length - 1]] : null;
}

/**
 * A piece cut on the fold, opened out: both halves mirrored along the fold line, for single-layer cutting.
 * Returns null when the piece has no fold edge or its cutting outline has no straight run along the fold.
 */
export function openFold(p: Piece): Piece | null {
  const fl = foldLine(p);
  if (!fl) return null;
  const [a, b] = fl;
  const o = p.outline;
  const n = o.length;
  const i = o.findIndex((q, k) => onLine(q, a, b) && onLine(o[(k + 1) % n], a, b));
  if (i < 0) return null;
  // chain from the vertex after the fold run, around the piece, back to the vertex where it starts
  const chain: Pt[] = [];
  for (let k = 1; k <= n; k++) chain.push(o[(i + k) % n]);
  while (chain.length > 2 && onLine(chain[1], a, b)) chain.shift(); // the fold run may have more vertices
  while (chain.length > 2 && onLine(chain[chain.length - 2], a, b)) chain.pop();
  const mirrored = chain.map((q) => reflect(q, a, b)).reverse();
  const outline = [...chain, ...mirrored.slice(1, -1)];
  const r = (q: Pt) => reflect(q, a, b);
  const rb = bounds(outline);
  return {
    ...p,
    outline,
    bounds: rb,
    edges: [
      ...p.edges.filter((e) => !e.fold),
      ...p.edges
        .filter((e) => !e.fold)
        .map((e) => ({
          ...e,
          pts: e.pts.map(r),
          notches: e.notches.map(([x, y, nx, ny]) => {
            const q = r([x, y]);
            const t = r([x + nx, y + ny]);
            return [q[0], q[1], t[0] - q[0], t[1] - q[1]] as [number, number, number, number];
          }),
        })),
    ],
    lines: [...p.lines, ...p.lines.map((l) => ({ ...l, pts: l.pts.map(r) })), { style: "fold", pts: [a, b] }],
    marks: [
      ...p.marks,
      ...p.marks.map((m) => {
        const q = r([m.x, m.y]);
        return { ...m, x: q[0], y: q[1] };
      }),
    ],
  };
}

/** Selected pieces in sets that fit the usable area; the first set is shown, the rest wait as next sets. */
export function pieceSets(pieces: Piece[], usable: Box, gap = 1): Sheet[] {
  const g = { w: usable[2], h: usable[3], margin: 0, content: usable };
  const fit = pieces.filter((p) => fitsArea(p, usable));
  return nestSheets(fit, g, gap, false);
}

export function fitsArea(p: Piece, [x0, y0, x1, y1]: Box): boolean {
  return [0, 90].some((rot) => {
    const [a, b, c, d] = placedBounds(p.outline, rot, false);
    return c - a <= x1 - x0 + 1e-9 && d - b <= y1 - y0 + 1e-9;
  });
}

export const SECTION_OVERLAP = 3;

export interface Sections {
  cols: number;
  rows: number;
  stepX: number;
  stepY: number;
  /** Bounds of the placed piece (rotated and mirrored), before translation. */
  x0: number;
  y0: number;
}

/** Sections of a piece larger than the usable area; neighbours share 3 cm. */
export function sections(p: Piece, rot: number, mirror: boolean, usable: Box): Sections {
  const [bx0, by0, bx1, by1] = placedBounds(p.outline, rot, mirror);
  const w = usable[2] - usable[0];
  const h = usable[3] - usable[1];
  const stepX = w - SECTION_OVERLAP;
  const stepY = h - SECTION_OVERLAP;
  return {
    cols: Math.max(1, Math.ceil((bx1 - bx0 - SECTION_OVERLAP) / stepX - 1e-9)),
    rows: Math.max(1, Math.ceil((by1 - by0 - SECTION_OVERLAP) / stepY - 1e-9)),
    stepX,
    stepY,
    x0: bx0,
    y0: by0,
  };
}

/** Translation that shows section k (row-major) in the usable area. */
export function sectionShift(s: Sections, k: number, usable: Box): { tx: number; ty: number } {
  const col = k % s.cols;
  const row = Math.floor(k / s.cols);
  return { tx: usable[0] - s.x0 - col * s.stepX, ty: usable[1] - s.y0 - row * s.stepY };
}

/** Section name: row letter and column number, as in the atelier web app. */
export const sectionName = (s: Sections, k: number): string =>
  `${String.fromCharCode(65 + Math.floor(k / s.cols))}${(k % s.cols) + 1}`;
