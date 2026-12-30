// Colour maths for the palette tool (plan section 11): OKLCH harmonies, contrast, thread matching, swatch
// sampling, and simulated colour-vision deficiency. Pure functions; no DOM.
import {
  clampChroma,
  converter,
  filterDeficiencyDeuter,
  filterDeficiencyProt,
  filterDeficiencyTrit,
  formatHex,
  parse,
  wcagContrast,
  type Oklch,
} from "culori";
import extras from "../data/engine-extras.json";

export type Rgb = [number, number, number];

const toOklch = converter("oklch");

/** "#a4161a" (any case, with or without #, 3 or 6 digits) as "#a4161a"; null when it is not a hex colour. */
export function normHex(s: string): string | null {
  const t = s.trim().replace(/^#?/, "#").toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(t)) return t;
  if (/^#[0-9a-f]{3}$/.test(t)) return "#" + [...t.slice(1)].map((c) => c + c).join("");
  return null;
}

export const hexToRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
export const rgbToHex = ([r, g, b]: Rgb): string =>
  "#" +
  [r, g, b]
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

export function oklch(hex: string): { l: number; c: number; h: number } {
  const o = toOklch(parse(hex)) as Oklch;
  return { l: o.l, c: o.c, h: o.h ?? 0 };
}

/** An OKLCH colour as sRGB hex, with the chroma reduced until it fits the sRGB gamut (hue and lightness kept). */
export function fromOklch(l: number, c: number, h: number): string {
  return formatHex(clampChroma({ mode: "oklch", l, c, h: ((h % 360) + 360) % 360 }, "oklch", "rgb"));
}

// ------------------------------------------------------------------ harmonies (computed in OKLCH)
export type Harmony = "complementary" | "split" | "analogous" | "triadic" | "tetradic" | "monochrome";
export const HARMONIES: Harmony[] = ["complementary", "split", "analogous", "triadic", "tetradic", "monochrome"];

const HUE_OFFSETS: Record<Exclude<Harmony, "monochrome">, number[]> = {
  complementary: [0, 180],
  split: [0, 150, 210],
  analogous: [-30, 0, 30],
  triadic: [0, 120, 240],
  tetradic: [0, 90, 180, 270],
};

/** Colours of a harmony around a base colour. Hue steps keep the base lightness and chroma; the monochrome rule
 * keeps hue and chroma and steps lightness evenly (0.25 to 0.9). The base colour is always in the result. */
export function harmony(base: string, rule: Harmony): string[] {
  const b = oklch(base);
  if (rule === "monochrome") {
    const steps = [0.25, 0.42, 0.59, 0.76, 0.9];
    const out = steps.map((l) => fromOklch(l, b.c, b.h));
    const near = steps.reduce((j, l, i) => (Math.abs(l - b.l) < Math.abs(steps[j] - b.l) ? i : j), 0);
    out[near] = normHex(base)!;
    return out;
  }
  return HUE_OFFSETS[rule].map((d) => (d === 0 ? normHex(base)! : fromOklch(b.l, b.c, b.h + d)));
}

// ------------------------------------------------------------------ contrast
/** Lightness difference below which neighbouring parts are hard to tell apart at arm's length:
 * 0.15 in OKLab L (inferred threshold, not from a standard). */
export const MIN_DELTA_L = 0.15;

export interface PairContrast {
  a: number;
  b: number;
  deltaL: number;
  wcag: number;
  low: boolean;
}

/** Every pair of colours, lowest lightness difference first. */
export function contrastPairs(hexes: string[]): PairContrast[] {
  const out: PairContrast[] = [];
  for (let a = 0; a < hexes.length; a++)
    for (let b = a + 1; b < hexes.length; b++) {
      const deltaL = Math.abs(oklch(hexes[a]).l - oklch(hexes[b]).l);
      out.push({ a, b, deltaL, wcag: wcagContrast(hexes[a], hexes[b]), low: deltaL < MIN_DELTA_L });
    }
  return out.sort((x, y) => x.deltaL - y.deltaL);
}

// ------------------------------------------------------------------ colour-vision deficiency
export type Vision = "normal" | "protanopia" | "deuteranopia" | "tritanopia";
export const VISIONS: Vision[] = ["normal", "protanopia", "deuteranopia", "tritanopia"];
const FILTERS = {
  protanopia: filterDeficiencyProt(1),
  deuteranopia: filterDeficiencyDeuter(1),
  tritanopia: filterDeficiencyTrit(1),
};

/** The colour as simulated for a full colour-vision deficiency (culori, Machado et al. 2009 matrices). */
export function simulate(hex: string, vision: Vision): string {
  if (vision === "normal") return hex;
  return formatHex(FILTERS[vision](parse(hex)!));
}

// ------------------------------------------------------------------ thread matching (same maths as the engine)
export interface Thread {
  name: string;
  hex: string;
  dmc: string;
}
export const THREADS: Thread[] = extras.threads;

/** sRGB (0 to 255) to CIELAB, D65, as dressgen.trace._srgb_to_lab, so the app picks the engine's thread. */
export function srgbToLab([r, g, b]: Rgb): [number, number, number] {
  const lin = [r, g, b].map((v) => {
    const c = v / 255;
    return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92;
  });
  const M = [
    [0.4124, 0.3576, 0.1805],
    [0.2126, 0.7152, 0.0722],
    [0.0193, 0.1192, 0.9505],
  ];
  const white = [0.95047, 1.0, 1.08883];
  const [fx, fy, fz] = M.map((row, i) => {
    const t = (row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]) / white[i];
    return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  });
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

const dist = (p: number[], q: number[]): number => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const THREAD_LAB = THREADS.map((t) => srgbToLab(hexToRgb(t.hex)));

/** Nearest thread by Delta E 1976. DMC numbers are recalled values: check every match on a physical card. */
export function nearestThread(hex: string): { thread: Thread; deltaE: number } {
  const lab = srgbToLab(hexToRgb(hex));
  let j = 0;
  THREAD_LAB.forEach((t, i) => {
    if (dist(t, lab) < dist(THREAD_LAB[j], lab)) j = i;
  });
  return { thread: THREADS[j], deltaE: dist(THREAD_LAB[j], lab) };
}

// ------------------------------------------------------------------ swatch sampling (k-means in Lab)
/** Seeded pseudo-random numbers (mulberry32), so a sample gives the same colours each time. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Sampled {
  hex: string;
  share: number;
}

/**
 * The k main colours of a set of pixels, largest share first (k-means in Lab with a k-means++ start, as the
 * engine's `brief palette`). Colours under 1 % of the pixels are dropped.
 */
export function sampleColours(pixels: Rgb[], k: number, seed = 1): Sampled[] {
  if (!pixels.length) return [];
  const lab = pixels.map(srgbToLab);
  const rand = rng(seed);
  const centres: number[][] = [lab[Math.floor(rand() * lab.length)]];
  while (centres.length < k) {
    const d = lab.map((p) => Math.min(...centres.map((c) => dist(p, c))) ** 2);
    const sum = d.reduce((s, v) => s + v, 0);
    if (sum === 0) break;
    let r = rand() * sum;
    let i = 0;
    while (i < d.length - 1 && r > d[i]) r -= d[i++];
    centres.push(lab[i]);
  }
  let label = new Array<number>(lab.length).fill(0);
  for (let it = 0; it < 25; it++) {
    label = lab.map((p) => centres.reduce((j, c, i) => (dist(p, c) < dist(p, centres[j]) ? i : j), 0));
    let moved = 0;
    centres.forEach((c, j) => {
      const mine = lab.filter((_, i) => label[i] === j);
      if (!mine.length) return;
      const m = [0, 1, 2].map((a) => mine.reduce((s, p) => s + p[a], 0) / mine.length);
      moved = Math.max(moved, dist(m, c));
      centres[j] = m;
    });
    if (moved < 0.05) break;
  }
  return centres
    .map((_, j) => {
      const mine = pixels.filter((_, i) => label[i] === j);
      const mean = [0, 1, 2].map((a) => mine.reduce((s, p) => s + p[a], 0) / Math.max(1, mine.length)) as Rgb;
      return { hex: rgbToHex(mean), share: mine.length / pixels.length };
    })
    .filter((s) => s.share >= 0.01)
    .sort((x, y) => y.share - x.share);
}
