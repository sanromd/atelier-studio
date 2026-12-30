import { describe, expect, it } from "vitest";
import extras from "../../src/data/engine-extras.json";
import {
  contrastPairs,
  harmony,
  HARMONIES,
  MIN_DELTA_L,
  nearestThread,
  normHex,
  oklch,
  sampleColours,
  simulate,
  VISIONS,
  type Rgb,
} from "../../src/palette/colour";
import { PRESETS } from "../../src/palette/presets";

const hueGap = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe("palette colour maths", () => {
  it("picks the engine's nearest thread with the same Delta E", () => {
    for (const c of extras.thread_cases) {
      const got = nearestThread(c.hex);
      expect(got.thread.name, c.hex).toBe(c.thread);
      expect(got.deltaE).toBeCloseTo(c.delta_e, 3);
    }
  });

  it("builds harmonies in OKLCH around the base colour", () => {
    const base = "#2f7a3a";
    for (const rule of HARMONIES) {
      const cols = harmony(base, rule);
      expect(cols, rule).toContain(base);
      expect(cols.every((c) => normHex(c) === c)).toBe(true);
    }
    const [a, b] = harmony(base, "complementary").map(oklch);
    expect(hueGap(a.h, b.h)).toBeGreaterThan(170); // gamut mapping keeps the hue within a few degrees
    const tri = harmony(base, "triadic").map(oklch);
    expect(hueGap(tri[0].h, tri[1].h)).toBeGreaterThan(110);
    const mono = harmony(base, "monochrome").map(oklch);
    expect(mono).toHaveLength(5);
    for (let i = 1; i < mono.length; i++) expect(mono[i].l).toBeGreaterThan(mono[i - 1].l);
  });

  it("flags neighbours whose lightness is too close", () => {
    const pairs = contrastPairs(["#a4161a", "#1e7b4a", "#f2ead8"]);
    expect(pairs).toHaveLength(3);
    expect(pairs[0].deltaL).toBeLessThan(pairs[2].deltaL);
    const redGreen = pairs.find((p) => p.a === 0 && p.b === 1)!;
    expect(redGreen.low).toBe(redGreen.deltaL < MIN_DELTA_L);
    const ivory = pairs.find((p) => p.a === 0 && p.b === 2)!;
    expect(ivory.low).toBe(false);
    expect(ivory.wcag).toBeGreaterThan(4.5);
  });

  it("simulates colour-vision deficiency: red and green move closer for deuteranopia", () => {
    expect(VISIONS).toContain("deuteranopia");
    expect(simulate("#a4161a", "normal")).toBe("#a4161a");
    const n = contrastPairs(["#c62828", "#2e7d32"])[0];
    const d = contrastPairs(["#c62828", "#2e7d32"].map((h) => simulate(h, "deuteranopia")))[0];
    const hueN = hueGap(oklch("#c62828").h, oklch("#2e7d32").h);
    const hueD = hueGap(oklch(simulate("#c62828", "deuteranopia")).h, oklch(simulate("#2e7d32", "deuteranopia")).h);
    expect(hueD).toBeLessThan(hueN);
    expect(d.deltaL).toBeGreaterThanOrEqual(0);
    expect(n.wcag).toBeGreaterThan(1);
  });

  it("samples the main colours of a swatch with their shares", () => {
    const px: Rgb[] = [
      ...Array.from({ length: 700 }, () => [164, 22, 26] as Rgb),
      ...Array.from({ length: 295 }, () => [30, 123, 74] as Rgb),
      ...Array.from({ length: 5 }, () => [255, 255, 255] as Rgb),
    ];
    const got = sampleColours(px, 3);
    expect(got[0]).toEqual({ hex: "#a4161a", share: 0.7 });
    expect(got[1]).toEqual({ hex: "#1e7b4a", share: 0.295 });
    expect(got).toHaveLength(2); // white is under 1 %
  });

  it("offers the four atelier palettes and four seasonal ones", () => {
    expect(PRESETS.filter((p) => p.id.startsWith("folk-"))).toHaveLength(4);
    expect(PRESETS.filter((p) => p.id.startsWith("season-"))).toHaveLength(4);
    for (const p of PRESETS) for (const c of p.colours) expect(normHex(c.hex)).toBe(c.hex);
  });
});
