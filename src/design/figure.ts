// Assembly figures (plan section 6), drawn from the real piece geometry. For a step that joins pieces, the
// first piece lies right side up; each further piece lies turned (and mirrored where that matches better) so that
// its joined edge lies along the edge of the drawn piece it is sewn to, on the other side of it, with the two seam
// allowances and 0.5 cm between the sewing lines. Joined edges are highlighted, the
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
  const pts = p.edges.find((e) => e.name === name)?.pts;
  return pts && pts.length >= 2 ? pts : null;
}

function notchMarks(p: Piece, ids: Set<string>): [number, number, number, number][] {
  return p.edges.flatMap((e) => e.notchGroups.filter((n) => ids.has(n.id)).flatMap((n) => n.marks));
}

function mapMark(f: Affine, [x, y, nx, ny]: [number, number, number, number]): [number, number, number, number] {
  const p = f([x, y]);
  const q = f([x + nx, y + ny]);
  return [p[0], p[1], q[0] - p[0], q[1] - p[1]];
}

function polyLength(pts: Pt[]): number {
  return pts.slice(1).reduce((t, p, i) => t + len(sub(p, pts[i])), 0);
}

function boundsOf(pts: Pt[]): [number, number, number, number] {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** The figure of one step, or null when the step has no figure or its pieces are not in the draft. The first
 *  joined piece lies right side up; every further piece of the step's joins lies against the piece it is joined
 *  to that is already drawn. */
export function stepFigure(step: Step, pieces: Map<string, Piece>): Figure | null {
  if (!step.figure) return null;
  const ids = new Set(step.joins.flatMap((j) => j.notches.flatMap((n) => [n.id, n.mate ?? ""])));
  const joins = step.joins.filter((j) => pieces.has(j.a.piece) && pieces.has(j.b.piece));
  const first = joins.find((j) => edgeOf(pieces.get(j.a.piece)!, j.a.edge) && edgeOf(pieces.get(j.b.piece)!, j.b.edge));
  if (!first) return sideBySide(step, pieces);
  const A = pieces.get(first.a.piece)!;
  const eA = edgeOf(A, first.a.edge)!;
  // a drawn piece: its transform, its side, and its outline in figure coordinates (cached for the overlap tests)
  const placed = new Map<string, { f: Affine; tone: Tone; outline: Pt[] }>([
    [A.code, { f: (p) => p, tone: "right", outline: A.outline }],
  ]);
  const failed = new Set<number>();
  // parts of each joined edge (as fractions of its length) that a drawn piece already covers
  const taken = new Map<string, [number, number][]>();
  const take = (code: string, edge: string, t: [number, number]) =>
    taken.set(`${code} ${edge}`, [...(taken.get(`${code} ${edge}`) ?? []), t]);
  const extent = (codes: string[], pick: (a: number, b: number) => number) => {
    let v: number | null = null;
    for (const c of codes) for (const p of placed.get(c)!.outline) v = v === null ? p[0] : pick(v, p[0]);
    return v ?? 0;
  };
  const minX = (codes: string[]) => extent(codes, Math.min);
  const maxX = (codes: string[]) => extent(codes, Math.max);
  let group: string[] = [A.code];
  let groupStart = -Infinity;
  // Place the other pieces, one join at a time, against the drawn piece that each is sewn to. When no join links a
  // drawn piece to one not yet drawn, the pieces left (two princess seams, a sleeve seam beside the side seams, a
  // piece whose join cannot be drawn) start a new group to the right of the drawn pieces.
  for (;;) {
    let grew = false;
    joins.forEach((j, i) => {
      const pa = placed.has(j.a.piece);
      const pb = placed.has(j.b.piece);
      if (pa === pb || failed.has(i)) return;
      const [on, add] = pa ? [j.a, j.b] : [j.b, j.a];
      const P = pieces.get(on.piece)!;
      const Q = pieces.get(add.piece)!;
      const eP = edgeOf(P, on.edge);
      const eQ = edgeOf(Q, add.edge);
      // only the notches of this join choose the placement: the other joins' notches would pull the wrong way
      const jids = new Set(j.notches.flatMap((n) => [n.id, n.mate ?? ""]));
      const g = placed.get(P.code)!.f;
      const at =
        eP && eQ
          ? placeAgainst(
              eP.map(g),
              centroid(P.sewing.map(g)),
              notchMarks(P, jids).map((m) => mapMark(g, m)),
              Q,
              eQ,
              notchMarks(Q, jids),
              on.sa + add.sa + GAP,
              group.map((c) => placed.get(c)!.outline),
              taken.get(`${P.code} ${on.edge}`) ?? [],
            )
          : null;
      if (!at) {
        failed.add(i);
        return;
      }
      placed.set(Q.code, { f: at.f, tone: at.tone, outline: Q.outline.map(at.f) });
      take(P.code, on.edge, at.tP);
      take(Q.code, add.edge, at.tQ);
      group.push(Q.code);
      grew = true;
    });
    if (grew) continue;
    // the group is complete: move it clear of the groups before it (a piece placed against its first piece can
    // reach back to the left)
    const shift = groupStart + SIDE_GAP - minX(group);
    if (shift > 0)
      for (const c of group) {
        const { f, tone } = placed.get(c)!;
        const g: Affine = (p) => {
          const q = f(p);
          return [q[0] + shift, q[1]];
        };
        placed.set(c, { f: g, tone, outline: pieces.get(c)!.outline.map(g) });
      }
    const next = joins.flatMap((j) => [j.a.piece, j.b.piece]).find((c) => !placed.has(c));
    if (!next) break;
    groupStart = maxX([...placed.keys()]);
    const P = pieces.get(next)!;
    const dx = groupStart + SIDE_GAP - P.bounds[0];
    const f: Affine = ([x, y]) => [x + dx, y];
    placed.set(P.code, { f, tone: "right", outline: P.outline.map(f) });
    group = [P.code];
  }
  const drawn = (code: string) => placed.has(code);
  // highlight an edge only when the piece it is sewn to is drawn too (a self-join counts: both sides are drawn)
  const joinedOn = (code: string) =>
    joins.flatMap((j) =>
      [
        [j.a, j.b],
        [j.b, j.a],
      ]
        .filter(([s, o]) => s.piece === code && drawn(o.piece))
        .flatMap(([s]) => {
          const pts = edgeOf(pieces.get(code)!, s.edge);
          return pts ? [pts] : [];
        }),
    );
  const sideA = sideOf(eA[0], eA[eA.length - 1], centroid(A.sewing));
  const arrow = arrowAlong(eA, sideA);
  const out: FigurePiece[] = [...placed].map(([code, { f, tone, outline }]) => {
    const P = pieces.get(code)!;
    const seen = new Set<string>();
    const joined = joinedOn(code).filter((e) => {
      const k = JSON.stringify(e);
      return seen.has(k) ? false : (seen.add(k), true);
    });
    return {
      code,
      tone,
      outline,
      joined: joined.map((e) => e.map(f)),
      notches: notchMarks(P, ids).map((m) => mapMark(f, m)),
    };
  });
  return finish(out, arrow);
}

/** Placement of piece Q with its edge eQ against a drawn edge eP (figure coordinates, with the drawn piece's
 *  centroid cP and notch marks notchP): Q lies on the other side of eP, `gap` cm from it. Of the four placements
 *  (Q's edge either way round, mirrored or not), keep the one whose edge and notches fall closest to eP: the seam is
 *  sewn with matching ends and notches. A mirrored piece lies wrong side up. Q then moves away from eP until it
 *  overlaps no outline in `drawn` (the pieces of its group; a gathered or eased edge is longer than its partner).
 *  Null when no placement exists or Q still overlaps 40 cm away: the caller draws Q in a group of its own. */
function placeAgainst(
  eP: Pt[],
  cP: Pt,
  notchP: [number, number, number, number][],
  Q: Piece,
  eQ: Pt[],
  notchQ: [number, number, number, number][],
  gap: number,
  drawn: Pt[][],
  taken: [number, number][],
): { f: Affine; tone: Tone; tP: [number, number]; tQ: [number, number] } | null {
  const cQ = centroid(Q.sewing);
  // When one edge is much shorter than the other (a front neckline against a collar that runs to the back), it is
  // sewn to one part of the longer edge: try the start, the middle, and the end of the longer edge. A part that
  // another piece of this step already covers costs more, so front and back go to different ends.
  const lP = polyLength(eP);
  const lQ = polyLength(eQ);
  const sub3 = (e: Pt[], r: number): { pts: Pt[]; t: [number, number] }[] =>
    [0, 0.5, 1].map((w) => {
      const t0 = w * (1 - r);
      return { pts: Array.from({ length: 21 }, (_, i) => along(e, t0 + (r * i) / 20)), t: [t0, t0 + r] };
    });
  const whole = (e: Pt[]) => [{ pts: e, t: [0, 1] as [number, number] }];
  const pairs =
    lQ < 0.8 * lP
      ? sub3(eP, lQ / lP).map((p) => ({ p, q: whole(eQ)[0] }))
      : lP < 0.8 * lQ
        ? sub3(eQ, lP / lQ).map((q) => ({ p: whole(eP)[0], q }))
        : [{ p: whole(eP)[0], q: whole(eQ)[0] }];
  const busy = (t: [number, number]) =>
    taken.reduce((x, [u0, u1]) => x + Math.max(0, Math.min(t[1], u1) - Math.max(t[0], u0)), 0);
  let best: {
    f: Affine;
    make: (shift: number) => Affine;
    tone: Tone;
    cost: number;
    side: number;
    tP: [number, number];
    tQ: [number, number];
  } | null = null;
  for (const { p, q } of pairs) {
    const a0 = p.pts[0];
    const a1 = p.pts[p.pts.length - 1];
    const side = sideOf(a0, a1, cP);
    for (const rev of [false, true])
      for (const mirror of [true, false]) {
        const [b0, b1] = rev ? [q.pts[q.pts.length - 1], q.pts[0]] : [q.pts[0], q.pts[q.pts.length - 1]];
        const make = (shift: number) => placeOn(a0, a1, b0, b1, mirror, shift);
        const f = make(-side * gap);
        if (sideOf(a0, a1, f(cQ)) === side) continue;
        let cost = 1000 * busy(p.t);
        for (let i = 0; i <= 10; i++)
          cost += len(sub(along(p.pts, i / 10), f(along(q.pts, rev ? 1 - i / 10 : i / 10))));
        for (const m of notchP)
          if (notchQ.length) cost += 4 * Math.min(...notchQ.map((n) => len(sub([m[0], m[1]], f([n[0], n[1]])))));
        if (!best || cost < best.cost - 1e-9)
          best = { f, make, tone: mirror ? "wrong" : "right", cost, side, tP: p.t, tQ: q.t };
      }
  }
  if (!best) return null;
  let f = best.f;
  const hits = (g: Affine) => {
    const o = Q.outline.map(g);
    return drawn.some((d) => overlaps(d, o));
  };
  for (let shift = gap + 1; shift <= gap + 40 && hits(f); shift += 1) f = best.make(-best.side * shift);
  // a piece that still overlaps after 40 cm is drawn in a group of its own
  if (hits(f)) return null;
  return { f, tone: best.tone, tP: best.tP, tQ: best.tQ };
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
