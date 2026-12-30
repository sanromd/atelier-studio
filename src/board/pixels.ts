// Pixel reads from board images (browser only): mean colour of a region, pixels for swatch sampling, and the
// PNG crop of a motif region for the exported brief.
import type { Pt } from "../engine/types";
import type { Region } from "../model/project";
import { rgbToHex, type Rgb } from "../palette/colour";

export interface Pixels {
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

/** The image scaled so its longer side is at most `maxSide` pixels. */
export async function loadPixels(blob: Blob, maxSide = 256): Promise<Pixels> {
  const bmp = await createImageBitmap(blob);
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * s));
  const h = Math.max(1, Math.round(bmp.height * s));
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext("2d")!;
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return { w, h, data: g.getImageData(0, 0, w, h).data };
}

/** Point in polygon (even-odd rule); points as fractions of the image size. */
export function inside([x, y]: Pt, poly: Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Opaque pixels, inside a region if one is given. */
export function pixelList(px: Pixels, poly?: Pt[]): Rgb[] {
  const out: Rgb[] = [];
  for (let y = 0; y < px.h; y++)
    for (let x = 0; x < px.w; x++) {
      const i = (y * px.w + x) * 4;
      if (px.data[i + 3] < 128) continue;
      if (poly && !inside([(x + 0.5) / px.w, (y + 0.5) / px.h], poly)) continue;
      out.push([px.data[i], px.data[i + 1], px.data[i + 2]]);
    }
  return out;
}

export function meanHex(pixels: Rgb[]): string | null {
  if (!pixels.length) return null;
  const m = [0, 1, 2].map((a) => pixels.reduce((s, p) => s + p[a], 0) / pixels.length) as Rgb;
  return rgbToHex(m);
}

/** PNG of the region's bounding box at the image's own resolution, transparent outside the region. */
export async function cropRegion(blob: Blob, r: Region): Promise<Uint8Array | null> {
  if (typeof OffscreenCanvas === "undefined") return null;
  const bmp = await createImageBitmap(blob);
  const xs = r.points.map((p) => p[0] * bmp.width);
  const ys = r.points.map((p) => p[1] * bmp.height);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const w = Math.max(1, Math.ceil(Math.max(...xs)) - x0);
  const h = Math.max(1, Math.ceil(Math.max(...ys)) - y0);
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext("2d")!;
  g.beginPath();
  r.points.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, x * bmp.width - x0, y * bmp.height - y0));
  g.closePath();
  g.clip();
  g.drawImage(bmp, -x0, -y0);
  bmp.close();
  const png = await c.convertToBlob({ type: "image/png" });
  return new Uint8Array(await png.arrayBuffer());
}

/** Ramer-Douglas-Peucker simplification of an open path (tolerance in the same units as the points). */
export function simplify(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-12;
  let far = 0;
  let at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / len;
    if (d > far) [far, at] = [d, i];
  }
  if (far <= tol) return [a, b];
  return [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)];
}

/** Simplification of a closed outline (the first point is not repeated at the end). */
export function simplifyClosed(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 4) return pts;
  const [x0, y0] = pts[0];
  let m = 1;
  pts.forEach(([x, y], i) => {
    if (Math.hypot(x - x0, y - y0) > Math.hypot(pts[m][0] - x0, pts[m][1] - y0)) m = i;
  });
  return [...simplify(pts.slice(0, m + 1), tol).slice(0, -1), ...simplify([...pts.slice(m), pts[0]], tol).slice(0, -1)];
}

/** Area of a closed polygon (absolute, same units squared). */
export function polyArea(pts: Pt[]): number {
  let s = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return Math.abs(s) / 2;
}
