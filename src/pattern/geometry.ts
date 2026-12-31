// Plane geometry for pattern pieces. Units: cm, y down.
import type { Pt } from "../engine/types";

export type Box = [number, number, number, number]; // x0, y0, x1, y1

export function bounds(pts: Pt[]): Box {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

/** Signed area (shoelace); positive for counter-clockwise in a y-up frame. */
export function signedArea(pts: Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

export const area = (pts: Pt[]): number => Math.abs(signedArea(pts));

export function centroid(pts: Pt[]): Pt {
  let a = 0,
    cx = 0,
    cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const f = x0 * y1 - x1 * y0;
    a += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  return a ? [cx / (3 * a), cy / (3 * a)] : pts[0];
}

/** Placement of a piece: mirror about x = 0, rotate by `rot` degrees, then translate. */
export interface Place {
  tx: number;
  ty: number;
  rot: number;
  mirror: boolean;
}

export const IDENTITY: Place = { tx: 0, ty: 0, rot: 0, mirror: false };

export function placeMap(v: Place): (p: Pt) => Pt {
  const r = (v.rot * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const m = v.mirror ? -1 : 1;
  return ([px, py]) => {
    const x = m * px;
    return [c * x - s * py + v.tx, s * x + c * py + v.ty];
  };
}

export function invPlaceMap(v: Place): (q: Pt) => Pt {
  const r = (v.rot * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const m = v.mirror ? -1 : 1;
  return ([qx, qy]) => {
    const x = qx - v.tx;
    const y = qy - v.ty;
    return [m * (c * x + s * y), -s * x + c * y];
  };
}

/** SVG transform attribute equal to `placeMap(v)`. */
export function placeTransform(v: Place): string {
  return `translate(${v.tx} ${v.ty}) rotate(${v.rot}) scale(${v.mirror ? -1 : 1} 1)`;
}

/** Bounds of a point set after rotation and mirror, without translation. */
export function placedBounds(pts: Pt[], rot: number, mirror: boolean): Box {
  return bounds(pts.map(placeMap({ tx: 0, ty: 0, rot, mirror })));
}

/** Clip a polygon (any simple polygon) to an axis-aligned box (Sutherland-Hodgman). */
export function clipToBox(pts: Pt[], [x0, y0, x1, y1]: Box): Pt[] {
  type Side = [(p: Pt) => boolean, (a: Pt, b: Pt) => Pt];
  const cutX =
    (x: number) =>
    (a: Pt, b: Pt): Pt => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])];
  const cutY =
    (y: number) =>
    (a: Pt, b: Pt): Pt => [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y];
  const sides: Side[] = [
    [(p) => p[0] >= x0, cutX(x0)],
    [(p) => p[0] <= x1, cutX(x1)],
    [(p) => p[1] >= y0, cutY(y0)],
    [(p) => p[1] <= y1, cutY(y1)],
  ];
  let out = pts;
  for (const [inside, cut] of sides) {
    const src = out;
    out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[(i + src.length - 1) % src.length];
      const b = src[i];
      if (inside(b)) {
        if (!inside(a)) out.push(cut(a, b));
        out.push(b);
      } else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) break;
  }
  return out;
}

export function pointInPolygon([x, y]: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

export function boxesOverlap(a: Box, b: Box, gap = 0): boolean {
  return a[0] < b[2] + gap && b[0] < a[2] + gap && a[1] < b[3] + gap && b[1] < a[3] + gap;
}

/** True when two simple polygons overlap (edges cross, or one contains the other). */
export function polygonsOverlap(p: Pt[], q: Pt[]): boolean {
  if (!boxesOverlap(bounds(p), bounds(q))) return false;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    for (let j = 0; j < q.length; j++) if (segmentsCross(a, b, q[j], q[(j + 1) % q.length])) return true;
  }
  return pointInPolygon(p[0], q) || pointInPolygon(q[0], p);
}

/** Reflect a point across the line through a and b. */
export function reflect(p: Pt, a: Pt, b: Pt): Pt {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  const fx = a[0] + t * dx;
  const fy = a[1] + t * dy;
  return [2 * fx - p[0], 2 * fy - p[1]];
}

export const pathD = (pts: Pt[], close = false): string =>
  "M" + pts.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).join("L") + (close ? "Z" : "");

/** Closed polyline round a circle (centre c, radius r, cm), for outputs that draw only polylines. */
export function circlePoints(c: Pt, r: number, n = 24): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)] as Pt;
  });
}
