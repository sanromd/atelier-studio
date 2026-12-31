// Assembly figures (plan section 6), drawn from the real piece geometry. For a step that joins two pieces, the
// first piece lies right side up; the second lies wrong side up, turned and mirrored so that its joined edge lies
// along the first piece's joined edge, on the other side of it, with the two seam allowances and 0.5 cm between
// the sewing lines. Joined edges are highlighted, the
// matching notches are marked, and an arrow inside the first piece shows the stitching direction (the edge's own
// direction). Units: cm, y down.
import type { Piece, Pt, Step } from "../engine/types";

export type Tone = "right" | "wrong";

export interface FigurePiece {
  code: string;
  tone: Tone;
  outline: Pt[];
  /** Joined edges of this step on this piece (sewing line). */
  joined: Pt[][];
  /** Notch marks of this step on this piece: [x, y, nx, ny]. */
  notches: [number, number, number, number][];
}

export interface Figure {
  pieces: FigurePiece[];
  /** Stitching direction: a polyline whose last point is the arrow head. */
  arrow: Pt[] | null;
  bounds: [number, number, number, number];
}

type Affine = (p: Pt) => Pt;
const GAP = 0.5;
const SIDE_GAP = 3;

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const len = (a: Pt): number => Math.hypot(a[0], a[1]);
const centroid = (pts: Pt[]): Pt => {
  const n = Math.max(1, pts.length);
  return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
};

/** Point at a fraction t (0 to 1) of a polyline's length. */
export function along(pts: Pt[], t: number): Pt {
  const segs = pts.slice(1).map((p, i) => len(sub(p, pts[i])));
  const total = segs.reduce((a, b) => a + b, 0);
  let left = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < segs.length; i++) {
    if (left <= segs[i] || i === segs.length - 1) {
      const f = segs[i] ? left / segs[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
    }
    left -= segs[i];
  }
  return pts[0];
}

/** Rotation and translation that put chord b0->b1 on chord a0->a1 (midpoints together), optionally a mirror
 *  across the chord line, then a shift of `shift` cm along the chord normal n = (-uy, ux). */
function placeOn(a0: Pt, a1: Pt, b0: Pt, b1: Pt, mirror: boolean, shift: number): Affine {
  const ang = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]) - Math.atan2(b1[1] - b0[1], b1[0] - b0[0]);
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const mb: Pt = [(b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2];
  const ma: Pt = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2];
  const l = len(sub(a1, a0)) || 1;
  const ux = (a1[0] - a0[0]) / l;
  const uy = (a1[1] - a0[1]) / l;
  return ([x, y]) => {
    const dx = x - mb[0];
    const dy = y - mb[1];
    const rx = dx * c - dy * s;
    const ry = dx * s + dy * c;
    const t = rx * ux + ry * uy;
    const n = (rx * -uy + ry * ux) * (mirror ? -1 : 1) + shift;
    return [ma[0] + t * ux - n * uy, ma[1] + t * uy + n * ux];
  };
}

/** Side of the chord a0->a1 that a point lies on: +1 along n = (-uy, ux), -1 against it. */
function sideOf(a0: Pt, a1: Pt, p: Pt): number {
  const l = len(sub(a1, a0)) || 1;
  const nx = -(a1[1] - a0[1]) / l;
  const ny = (a1[0] - a0[0]) / l;
  const ma: Pt = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2];
  return (p[0] - ma[0]) * nx + (p[1] - ma[1]) * ny >= 0 ? 1 : -1;
}

function inside(poly: Pt[], [x, y]: Pt): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** True when two outlines overlap (a vertex of one lies inside the other; outlines have dense vertices). */
function overlaps(a: Pt[], b: Pt[]): boolean {
  return b.some((p) => inside(a, p)) || a.some((p) => inside(b, p));
}

function edgeOf(p: Piece, name: string): Pt[] | null {
  return p.edges.find((e) => e.name === name)?.pts ?? null;
}

function notchMarks(p: Piece, ids: Set<string>): [number, number, number, number][] {
  return p.edges.flatMap((e) => e.notchGroups.filter((n) => ids.has(n.id)).flatMap((n) => n.marks));
}

function mapMark(f: Affine, [x, y, nx, ny]: [number, number, number, number]): [number, number, number, number] {
  const p = f([x, y]);
  const q = f([x + nx, y + ny]);
  return [p[0], p[1], q[0] - p[0], q[1] - p[1]];
}

function boundsOf(pts: Pt[]): [number, number, number, number] {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** The figure of one step, or null when the step has no figure or its pieces are not in the draft. */
export function stepFigure(step: Step, pieces: Map<string, Piece>): Figure | null {
  if (!step.figure) return null;
  const ids = new Set(step.joins.flatMap((j) => j.notches.flatMap((n) => [n.id, n.mate ?? ""])));
  const first = step.joins.find((j) => pieces.has(j.a.piece) && pieces.has(j.b.piece));
  if (!first) return sideBySide(step, pieces);
  const A = pieces.get(first.a.piece)!;
  const B = pieces.get(first.b.piece)!;
  const eA = edgeOf(A, first.a.edge);
  const eB = edgeOf(B, first.b.edge);
  if (!eA || !eB) return sideBySide(step, pieces);
  const joinedOn = (code: string) =>
    step.joins.flatMap((j) =>
      [j.a, j.b]
        .filter((s) => s.piece === code)
        .flatMap((s) => {
          const pts = edgeOf(pieces.get(code)!, s.edge);
          return pts ? [pts] : [];
        }),
    );
  const a0 = eA[0];
  const a1 = eA[eA.length - 1];
  const sideA = sideOf(a0, a1, centroid(A.sewing));
  const arrow = arrowAlong(eA, sideA);
  const out: FigurePiece[] = [
    { code: A.code, tone: "right", outline: A.outline, joined: joinedOn(A.code), notches: notchMarks(A, ids) },
  ];
  if (A.code !== B.code) {
    // B lies on the other side of A's edge. Of the four placements (B's edge either way round, mirrored or not)
    // that do this, keep the one whose edge and notches fall closest to A's: the seam is sewn with matching ends
    // and notches. A mirrored piece lies wrong side up.
    const notchA = notchMarks(A, ids);
    const notchB = notchMarks(B, ids);
    const cB = centroid(B.sewing);
    const gap = first.a.sa + first.b.sa + GAP;
    let best: { f: Affine; tone: Tone; cost: number; b0: Pt; b1: Pt } | null = null;
    for (const rev of [false, true])
      for (const mirror of [true, false]) {
        const [b0, b1] = rev ? [eB[eB.length - 1], eB[0]] : [eB[0], eB[eB.length - 1]];
        const f = placeOn(a0, a1, b0, b1, mirror, -sideA * gap);
        if (sideOf(a0, a1, f(cB)) === sideA) continue;
        let cost = 0;
        for (let i = 0; i <= 10; i++) cost += len(sub(along(eA, i / 10), f(along(eB, rev ? 1 - i / 10 : i / 10))));
        for (const m of notchA)
          if (notchB.length) cost += 4 * Math.min(...notchB.map((n) => len(sub([m[0], m[1]], f([n[0], n[1]])))));
        if (!best || cost < best.cost - 1e-9) best = { f, tone: mirror ? "wrong" : "right", cost, b0, b1 };
      }
    if (best) {
      // a gathered or eased edge is longer than its partner: move B away until the outlines do not overlap
      let f = best.f;
      for (let shift = gap; shift <= gap + 40 && overlaps(A.outline, B.outline.map(f)); shift += 1)
        f = placeOn(a0, a1, best.b0, best.b1, best.tone === "wrong", -sideA * shift);
      out.push({
        code: B.code,
        tone: best.tone,
        outline: B.outline.map(f),
        joined: joinedOn(B.code).map((e) => e.map(f)),
        notches: notchB.map((m) => mapMark(f, m)),
      });
    }
  }
  return finish(out, arrow);
}

/** Arrow 1 cm inside the piece (on side `side` of the edge, as in sideOf) along its edge, from 15 % to 85 %. */
function arrowAlong(edge: Pt[], side: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = 0.15 + (0.7 * i) / 14;
    const p = along(edge, t);
    const q = along(edge, Math.min(1, t + 0.01));
    const d = sub(q, p);
    const l = len(d) || 1;
    pts.push([p[0] - (side * d[1]) / l, p[1] + (side * d[0]) / l]);
  }
  return pts;
}

/** Pieces of a step without a join (for example a stay-stitch or an interfacing step), side by side. */
function sideBySide(step: Step, pieces: Map<string, Piece>): Figure | null {
  const list = step.pieces
    .map((c) => pieces.get(c))
    .filter((p): p is Piece => !!p)
    .slice(0, 2);
  if (!list.length) return null;
  let x = 0;
  const out = list.map((p) => {
    const [x0, y0] = p.bounds;
    const dx = x - x0;
    x += p.bounds[2] - x0 + SIDE_GAP;
    const f: Affine = ([a, b]) => [a + dx, b - y0];
    return { code: p.code, tone: "right" as Tone, outline: p.outline.map(f), joined: [], notches: [] };
  });
  return finish(out, null);
}

function finish(pieces: FigurePiece[], arrow: Pt[] | null): Figure {
  const all = pieces.flatMap((p) => p.outline).concat(arrow ?? []);
  return { pieces, arrow, bounds: boundsOf(all) };
}
