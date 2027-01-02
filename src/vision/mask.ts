// Pure helpers of the segmenter (plan section 10.5): model input from pixels, prompt points, and the outline of the
// selected element from the decoder's mask logits. No DOM: the vision worker and the unit tests both use them.
import type { Pt } from "../engine/types";
import type { ModelInfo, PromptPoint } from "./types";

export interface Rgba {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

/** Size of the image inside the model frame, longer side = `side`. */
export function frameSize(w: number, h: number, side: number): { fw: number; fh: number; scale: number } {
  const scale = side / Math.max(w, h);
  return { fw: Math.max(1, Math.round(w * scale)), fh: Math.max(1, Math.round(h * scale)), scale };
}

/** Normalised NCHW float input, image at the top left of a side x side square, zero padding. `px` is already scaled. */
export function modelInput(px: Rgba, m: Pick<ModelInfo, "side" | "mean" | "std">): Float32Array {
  const n = m.side * m.side;
  const out = new Float32Array(3 * n);
  for (let y = 0; y < Math.min(px.h, m.side); y++)
    for (let x = 0; x < Math.min(px.w, m.side); x++) {
      const i = (y * px.w + x) * 4;
      const o = y * m.side + x;
      for (let c = 0; c < 3; c++) out[c * n + o] = (px.data[i + c] - m.mean[c]) / m.std[c];
    }
  return out;
}

/** Points in the model frame, [x, y, label] each, ending with the padding point (0, 0, -1). */
export function promptTensor(points: PromptPoint[], fw: number, fh: number): Float32Array {
  const out = new Float32Array((points.length + 1) * 3);
  points.forEach((p, i) => out.set([p.at[0] * fw, p.at[1] * fh, p.add ? 1 : 0], i * 3));
  out.set([0, 0, -1], points.length * 3);
  return out;
}

/** The mask to use: mask 0 for several points, otherwise the best scored of masks 1 to n-1. */
export function pickMask(
  out: Float32Array,
  m: Pick<ModelInfo, "grid" | "masks">,
  points: number,
): { k: number; score: number } {
  const scores = out.subarray(m.grid * m.grid * m.masks);
  if (points > 1 || m.masks === 1) return { k: 0, score: scores[0] };
  let k = 1;
  for (let i = 2; i < m.masks; i++) if (scores[i] > scores[k]) k = i;
  return { k, score: scores[k] };
}

/**
 * Binary mask of the image area at `cell` frame pixels per cell: logits of mask `k` resampled bilinearly from the
 * grid (which covers the padded side x side frame), then thresholded at 0.
 */
export function imageMask(
  out: Float32Array,
  k: number,
  m: Pick<ModelInfo, "grid" | "side">,
  fw: number,
  fh: number,
  cell: number,
): { w: number; h: number; on: Uint8Array } {
  const g = m.grid;
  const logits = out.subarray(k * g * g, (k + 1) * g * g);
  const w = Math.max(1, Math.round(fw / cell));
  const h = Math.max(1, Math.round(fh / cell));
  const per = m.side / g; // frame pixels per grid cell
  const on = new Uint8Array(w * h);
  const at = (x: number, y: number) => logits[Math.min(g - 1, Math.max(0, y)) * g + Math.min(g - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const gx = ((x + 0.5) * cell) / per - 0.5;
      const gy = ((y + 0.5) * cell) / per - 0.5;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const tx = gx - x0;
      const ty = gy - y0;
      const v =
        at(x0, y0) * (1 - tx) * (1 - ty) +
        at(x0 + 1, y0) * tx * (1 - ty) +
        at(x0, y0 + 1) * (1 - tx) * ty +
        at(x0 + 1, y0 + 1) * tx * ty;
      on[y * w + x] = v > 0 ? 1 : 0;
    }
  return { w, h, on };
}

/** Connected parts (4-neighbour) of a binary mask: label per cell (0 = off) and the size of each label. */
export function components(on: Uint8Array, w: number, h: number): { label: Int32Array; sizes: number[] } {
  const label = new Int32Array(w * h);
  const sizes = [0];
  const stack: number[] = [];
  for (let s = 0; s < on.length; s++) {
    if (!on[s] || label[s]) continue;
    const id = sizes.length;
    let n = 0;
    label[s] = id;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      n++;
      const x = i % w;
      const y = (i - x) / w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1])
        if (j >= 0 && on[j] && !label[j]) {
          label[j] = id;
          stack.push(j);
        }
    }
    sizes.push(n);
  }
  return { label, sizes };
}

/** The part the user clicked: the one that holds most add points; with none, the largest. 0 when the mask is empty. */
export function chosenPart(label: Int32Array, sizes: number[], w: number, h: number, points: PromptPoint[]): number {
  const hits = new Map<number, number>();
  for (const p of points) {
    if (!p.add) continue;
    const x = Math.min(w - 1, Math.max(0, Math.floor(p.at[0] * w)));
    const y = Math.min(h - 1, Math.max(0, Math.floor(p.at[1] * h)));
    const id = label[y * w + x];
    if (id) hits.set(id, (hits.get(id) ?? 0) + 1);
  }
  let best = 0;
  for (const [id, n] of hits)
    if (!best || n > hits.get(best)! || (n === hits.get(best)! && sizes[id] > sizes[best])) best = id;
  if (best) return best;
  for (let id = 1; id < sizes.length; id++) if (!best || sizes[id] > sizes[best]) best = id;
  return best;
}

// Moore neighbours, clockwise with y pointing down: W, NW, N, NE, E, SE, S, SW.
const DX = [-1, -1, 0, 1, 1, 1, 0, -1];
const DY = [0, -1, -1, -1, 0, 1, 1, 1];

/** Outer boundary of one labelled part by Moore-neighbour tracing (Jacob's stop), as cells [x, y] in order. */
export function trace(label: Int32Array, w: number, h: number, id: number): [number, number][] {
  const inPart = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && label[y * w + x] === id;
  const s = label.indexOf(id);
  if (s < 0) return [];
  const sx = s % w;
  const sy = (s - sx) / w;
  const out: [number, number][] = [];
  let x = sx;
  let y = sy;
  let back = 0; // the start is the first cell in raster order, so its west neighbour is outside the part
  let firstMove = -1;
  for (let step = 0; step < 4 * w * h + 8; step++) {
    let found = -1;
    for (let k = 1; k <= 8; k++) {
      const d = (back + k) % 8;
      if (inPart(x + DX[d], y + DY[d])) {
        found = d;
        break;
      }
    }
    if (found < 0) return [[sx, sy]]; // a single cell
    if (x === sx && y === sy) {
      if (firstMove < 0) firstMove = found;
      else if (found === firstMove) break;
    }
    out.push([x, y]);
    const nx = x + DX[found];
    const ny = y + DY[found];
    // the last cell checked before `found` is outside the part and next to the new cell: the new backtrack
    const prev = (found + 7) % 8;
    const bx = x + DX[prev] - nx;
    const by = y + DY[prev] - ny;
    back = DX.findIndex((dx, i) => dx === bx && DY[i] === by);
    x = nx;
    y = ny;
  }
  return out;
}

/** Douglas-Peucker on a closed outline (tolerance in the outline's units). */
export function simplifyLoop(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length < 4) return pts;
  // split at the point farthest from the first so both halves are open polylines
  let far = 0;
  let dmax = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
    if (d > dmax) [dmax, far] = [d, i];
  }
  const dp = (a: [number, number][]): [number, number][] => {
    if (a.length < 3) return a;
    const [x1, y1] = a[0];
    const [x2, y2] = a[a.length - 1];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    let imax = 0;
    let best = -1;
    for (let i = 1; i < a.length - 1; i++) {
      const d = Math.abs((x2 - x1) * (y1 - a[i][1]) - (x1 - a[i][0]) * (y2 - y1)) / len;
      if (d > best) [best, imax] = [d, i];
    }
    if (best <= tol) return [a[0], a[a.length - 1]];
    return [...dp(a.slice(0, imax + 1)).slice(0, -1), ...dp(a.slice(imax))];
  };
  const a = dp(pts.slice(0, far + 1));
  const b = dp([...pts.slice(far), pts[0]]);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

/** Shoelace area of a closed outline. */
export function loopArea(pts: Pt[]): number {
  let s = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return Math.abs(s) / 2;
}

/**
 * Outline of the clicked element from a decoder output: pick the mask, threshold it over the image area, keep the
 * clicked part, trace and simplify its outer boundary. Fractions of the image size; null when nothing is selected.
 */
export function outlineFromMasks(
  out: Float32Array,
  m: Pick<ModelInfo, "grid" | "side" | "masks">,
  fw: number,
  fh: number,
  points: PromptPoint[],
): { outline: Pt[]; score: number; area: number } | null {
  const { k, score } = pickMask(out, m, points.length);
  const cell = Math.max(1, Math.max(fw, fh) / 512);
  const { w, h, on } = imageMask(out, k, m, fw, fh, cell);
  const { label, sizes } = components(on, w, h);
  const id = chosenPart(label, sizes, w, h, points);
  if (!id) return null;
  const loop = simplifyLoop(trace(label, w, h, id), 0.75);
  if (loop.length < 3) return null;
  const outline = loop.map(([x, y]): Pt => [
    Math.min(1, Math.max(0, (x + 0.5) / w)),
    Math.min(1, Math.max(0, (y + 0.5) / h)),
  ]);
  const area = loopArea(outline);
  if (area < 1e-5) return null;
  return { outline, score: Math.min(1, Math.max(0, score)), area };
}
