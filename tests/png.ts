// Small PNG files for tests, written without a canvas.
import { strToU8, zlibSync } from "fflate";

function crc32(d: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of d) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

type Rgb = [number, number, number];

/**
 * A PNG (8-bit RGB) of w x h pixels: colour `a` on the left, `b` (default `a`) on the right half, then each
 * rectangle [x0, y0, x1, y1] (pixels) filled with its colour.
 */
export function png(
  w: number,
  h: number,
  a: Rgb,
  b: Rgb = a,
  rects: [number, number, number, number, Rgb][] = [],
): Uint8Array {
  const raw = new Uint8Array((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(x < w / 2 ? a : b, y * (w * 3 + 1) + 1 + x * 3);
  for (const [x0, y0, x1, y1, c] of rects)
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) raw.set(c, y * (w * 3 + 1) + 1 + x * 3);
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const v = new DataView(out.buffer);
    v.setUint32(0, data.length);
    out.set(strToU8(type), 4);
    out.set(data, 8);
    v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlibSync(raw)),
    chunk("IEND", new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
