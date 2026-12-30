import { describe, expect, it } from "vitest";
import type { Pt } from "../../src/engine/types";
import { apply, homography, invert, localScale } from "../../src/output/projector/homography";
import { area, bounds, clipToBox, invPlaceMap, placeMap, type Box } from "../../src/pattern/geometry";
import {
  fitsArea,
  openFold,
  pieceSets,
  sectionShift,
  sections,
  SECTION_OVERLAP,
} from "../../src/output/projector/pieces";
import { clampUsable, gridPasses, gridSpots, GRID_SPOTS } from "../../src/output/projector/settings";
import { sheetIssues } from "../../src/output/print/layout";
import { chartDraft } from "./helpers";

describe("homography (ported from the atelier)", () => {
  const src: Pt[] = [
    [0, 0],
    [120, 0],
    [120, 80],
    [0, 80],
  ];
  const dst: Pt[] = [
    [100, 120],
    [1700, 90],
    [1760, 1000],
    [60, 980],
  ];
  const H = homography(src, dst);
  it("maps the four corners exactly and inverts", () => {
    src.forEach((p, i) => {
      const q = apply(H, p);
      expect(Math.hypot(q[0] - dst[i][0], q[1] - dst[i][1])).toBeLessThan(1e-6);
    });
    const p: Pt = [13.7, 61.2];
    const b = apply(invert(H), apply(H, p));
    expect(Math.hypot(b[0] - p[0], b[1] - p[1])).toBeLessThan(1e-9);
    expect(localScale(H, [60, 40])[0]).toBeGreaterThan(0);
  });
  it("maps a 100 mm square to 100 mm when the corners are placed exactly (scale model)", () => {
    // a projector whose pixels are 0.75 mm on the table, with keystone; the calibration recovers 1:1
    const true_ = (q: Pt): Pt => {
      const w = 1 + 0.0004 * q[1];
      return [(q[0] / 0.075 + 3 * q[1]) / w, q[1] / 0.075 / w];
    };
    const Hc = homography(src, src.map(true_));
    const back = invert(Hc);
    for (const [x, y] of [
      [5, 5],
      [55, 35],
      [105, 65],
    ] as Pt[]) {
      const a = apply(back, true_([x, y]));
      const b = apply(back, true_([x + 10, y]));
      expect(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - 10)).toBeLessThan(1e-6);
    }
  });
});

describe("pieces on the table", () => {
  const d = chartDraft("D1", "152");
  const by = new Map(d.pieces.map((p) => [p.code, p]));
  it("opens a fold piece to twice its area, symmetric about the fold", () => {
    const p = by.get("D1-A-1")!; // blouse front, cut 1 on fold
    const o = openFold(p)!;
    expect(o).not.toBeNull();
    expect(area(o.outline) / area(p.outline)).toBeCloseTo(2, 3);
    const [x0, , x1] = bounds(o.outline);
    expect(x0).toBeCloseTo(-x1, 3); // the fold is the line x = 0
  });
  it("lays selected pieces in sets inside the usable area without overlaps", () => {
    const usable: Box = [10, 5, 110, 75];
    const fit = d.pieces.filter((p) => fitsArea(p, usable));
    const sets = pieceSets(fit, usable);
    const g = { w: 200, h: 200, margin: 0, content: usable };
    expect(sets.flatMap((s) => s.items).length).toBe(fit.length);
    for (const s of sets) expect(sheetIssues(s, by, g)).toEqual([]);
    expect(sets[0].items.length).toBeGreaterThanOrEqual(3); // three selected pieces at once
  });
  it("shows a piece larger than the area in sections that share 3 cm and cover it", () => {
    const usable: Box = [0, 0, 100, 60];
    const p = by.get("D1-S")!; // sash 193 x 33.3 cm
    expect(fitsArea(p, usable)).toBe(false);
    const s = sections(p, 0, false, usable);
    expect(s.cols * s.rows).toBeGreaterThan(1);
    let sum = 0;
    for (let k = 0; k < s.cols * s.rows; k++) {
      const { tx, ty } = sectionShift(s, k, usable);
      const poly = p.outline.map(placeMap({ tx, ty, rot: 0, mirror: false }));
      const col = k % s.cols;
      const row = Math.floor(k / s.cols);
      const core: Box = [
        0,
        0,
        col === s.cols - 1 ? 100 : 100 - SECTION_OVERLAP,
        row === s.rows - 1 ? 60 : 60 - SECTION_OVERLAP,
      ];
      sum += area(clipToBox(poly, core));
    }
    expect(sum).toBeCloseTo(area(p.outline), 6);
  });
  it("reads cut counts from the engine's cut record", () => {
    const by = new Map(chartDraft("D4", "110").pieces.map((p) => [p.code, p]));
    expect(by.get("D4-A-2")!.cutRecord).toMatchObject({ count: 2, mirror: true, onFold: false, bias: false });
    expect(by.get("D4-A-1")!.cutRecord.onFold).toBe(true);
    expect(by.get("D4-A-5")!.cutRecord.bias).toBe(true);
    expect(by.get("D4-B-1")!.cutRecord.count).toBe(4);
    expect(by.get("D4-G-1")!.cutRecord).toMatchObject({ count: 2, lining: 2, interfacing: 2, nap: "one_way" });
  });
});

describe("grid test", () => {
  it("passes only when all five squares are within 1 mm", () => {
    const ok = GRID_SPOTS.map((name) => ({ name, measuredMm: 100.8 }));
    expect(gridPasses(ok)).toBe(true);
    expect(gridPasses(ok.map((r, i) => (i === 3 ? { ...r, measuredMm: 101.2 } : r)))).toBe(false);
    expect(gridPasses(ok.slice(1))).toBe(false);
  });
  it("puts the test squares at the centre and the corners of the usable area", () => {
    const s = gridSpots({ x: 10, y: 5, w: 80, h: 50 });
    expect(s.centre).toEqual([45, 25]);
    expect(s.bottomRight).toEqual([80, 45]);
    expect(clampUsable({ x: 90, y: 0, w: 50, h: 50 }, 100, 60)).toEqual({ x: 50, y: 0, w: 50, h: 50 });
  });
});

describe("piece placement (rotate, mirror, move) inverts exactly, as in the atelier's geometry test", () => {
  it("maps a point back for every rotation, with and without mirroring", () => {
    for (const rot of [0, 90, 180, 270])
      for (const mirror of [false, true]) {
        const v = { tx: 5, ty: -7, rot, mirror };
        const [x, y] = invPlaceMap(v)(placeMap(v)([3, 4]));
        expect(Math.hypot(x - 3, y - 4)).toBeLessThan(1e-9);
      }
  });
});
