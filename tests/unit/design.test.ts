// Phase 2 (plan section 10.3): editing a spec against the component catalogue, and the assembly figures.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { tt } from "../../src/i18n";
import type { ApiComponents, ApiDraft, Pt } from "../../src/engine/types";
import { along, stepFigure } from "../../src/design/figure";
import { blankSpec, choices, clampParam, problems, setComponent, setFabric, setParam } from "../../src/design/spec";
import { chartDraft, DATA, ROOT } from "./helpers";

const cat = JSON.parse(fs.readFileSync(path.join(DATA, "components.json"), "utf8")) as ApiComponents;

const hasCPython = (() => {
  try {
    execFileSync("python3", ["-c", "import numpy, shapely"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

function draft(req: unknown): ApiDraft & { error?: unknown; errors?: unknown[] } {
  const prog = `import json, sys; sys.path.insert(0, ${JSON.stringify(path.join(ROOT, "engine"))})
from dressgen import api; print(json.dumps(api.draft(json.load(sys.stdin))))`;
  return JSON.parse(
    execFileSync("python3", ["-c", prog], { input: JSON.stringify(req), encoding: "utf8", maxBuffer: 64 << 20 }),
  ) as ApiDraft;
}

describe("spec editing", () => {
  it("offers the dress components of the first set (plan section 8.1)", () => {
    expect(choices(cat, "dress", "skirt").map((c) => c.type)).toEqual([
      "circle",
      "gathered",
      "gored",
      "a_line",
      "tiered",
    ]);
    expect(choices(cat, "dress", "sleeve")).toHaveLength(6);
    expect(choices(cat, "dress", "neckline")).toHaveLength(6);
  });

  it("changes a component, keeps its piece code, and clamps parameters to their range", () => {
    let s = blankSpec("P1", "Test", "cotton lawn");
    s = setComponent(s, "A", "skirt", "circle");
    s = setParam(s, "A", "skirt", "fraction", 0.5);
    const skirt = s.garments[0].components.find((c) => c.slot === "skirt")!;
    expect(skirt).toEqual({ slot: "skirt", type: "circle", params: { fraction: 0.5 } });
    s = setComponent(s, "A", "collar", "");
    expect(s.garments[0].components.some((c) => c.slot === "collar")).toBe(false);
    const ratio = cat.components
      .find((c) => c.slot === "skirt" && c.type === "gathered")!
      .params.find((x) => x.key === "ratio")!;
    expect(clampParam(ratio, 9)).toBe(ratio.max);
    expect(setFabric(s, "A", "linen").fabrics).toEqual([["linen", "dress"]]);
  });

  it("finds incompatible components with the engine's codes and words", () => {
    let s = setComponent(blankSpec("P1", "Test", "cotton lawn"), "A", "neckline", "boat");
    s = setComponent(s, "A", "collar", "frill");
    s = setComponent(s, "A", "closure", "");
    const got = problems(s, cat).map(tt);
    expect(got).toHaveLength(2);
    expect(got[0]).toMatch(/closure/i);
    expect(got[1]).toMatch(/does not combine with/);
  });

  it.skipIf(!hasCPython)("gives the same problems as the engine's validation", () => {
    let s = setComponent(blankSpec("P1", "Test", "cotton lawn"), "A", "bodice", "yoke");
    s = setComponent(s, "A", "skirt", "circle");
    const r = draft({ spec: s, size: "110" });
    expect((r.errors as never[]).map(tt)).toEqual(problems(s, cat).map(tt));
  });

  it.skipIf(!hasCPython)("drafts a plain dress that passes every check at 104 and 140 cm", () => {
    for (const size of ["104", "140"]) {
      const r = draft({ spec: blankSpec("P1", "Test", "cotton lawn"), size });
      expect(r.error).toBeUndefined();
      const fails = [...r.checks, ...r.seam_checks, ...r.assembly_checks, ...r.tolerances].filter((c) => !c.ok);
      expect(fails.map((c) => tt(c.text))).toEqual([]);
      expect(r.flat.shapes.length).toBeGreaterThan(5);
    }
  });
});

describe("assembly figures", () => {
  const d = chartDraft("D4", "110");
  const pieces = new Map(d.pieces.map((p) => [p.code, p]));

  it("draw every step that asks for a figure", () => {
    const want = d.assembly.filter((s) => s.figure && s.pieces.length);
    expect(want.length).toBeGreaterThan(10);
    for (const s of want) expect(stepFigure(s, pieces), s.id).not.toBeNull();
    expect(
      stepFigure(
        d.assembly.find((s) => !s.figure)!,
        pieces,
      ),
    ).toBeNull();
  });

  it("lay the second piece along the first piece's joined edge, on its other side", () => {
    const s = d.assembly.find((x) => x.id === "A.shoulders")!;
    const f = stepFigure(s, pieces)!;
    expect(f.pieces.map((p) => p.tone)).toEqual(["right", "wrong"]);
    const [a, b] = f.pieces.map((p) => p.joined[0]);
    // the joined edges run side by side, the two seam allowances and 0.5 cm apart (2.5 cm here)
    for (const t of [0, 0.5, 1])
      expect(Math.min(dist(along(a, t), along(b, t)), dist(along(a, t), along(b, 1 - t)))).toBeCloseTo(2.5, 0);
    // the arrow runs inside the first piece, in the edge's direction
    expect(f.arrow!.length).toBeGreaterThan(2);
  });

  it("move a gathered piece clear of the piece it is sewn to", () => {
    const f = stepFigure(
      d.assembly.find((x) => x.id === "A.set_sleeve")!,
      pieces,
    )!;
    const [a, b] = f.pieces.map((p) => p.outline);
    expect(b.some((p) => insidePoly(a, p))).toBe(false);
    expect(f.pieces[0].notches.length).toBeGreaterThan(0);
    expect(f.pieces[1].notches.length).toBeGreaterThan(0);
  });

  it("draw every piece of a seam that joins three pieces, each against the piece it is sewn to", () => {
    const f = stepFigure(
      d.assembly.find((x) => x.id === "A.collar_place")!,
      pieces,
    )!;
    expect(f.pieces.map((p) => p.code).sort()).toEqual(["D4-A-1", "D4-A-2", "D4-A-6"]);
    for (const p of f.pieces) expect(p.joined.length, p.code).toBeGreaterThan(0);
    const collar = f.pieces.find((p) => p.code === "D4-A-6")!;
    expect(collar.joined).toHaveLength(1); // the collar's neck edge, drawn once
  });

  it("draw joins that are not linked to each other as separate groups, without overlap", () => {
    for (const id of ["G.vest_princess", "A.side_and_sleeve"]) {
      const f = stepFigure(
        d.assembly.find((x) => x.id === id)!,
        pieces,
      )!;
      const codes = new Set(d.assembly.find((x) => x.id === id)!.joins.flatMap((j) => [j.a.piece, j.b.piece]));
      expect(new Set(f.pieces.map((p) => p.code)), id).toEqual(codes);
      for (const a of f.pieces)
        for (const b of f.pieces)
          if (a !== b)
            expect(
              b.outline.some((p) => insidePoly(a.outline, p)),
              `${id} ${a.code} ${b.code}`,
            ).toBe(false);
    }
  });

  it("lay each further piece with its joined edge beside its partner's edge", () => {
    for (const id of ["A.shoulders", "A.set_sleeve", "G.vest_princess"]) {
      const s = d.assembly.find((x) => x.id === id)!;
      const f = stepFigure(s, pieces)!;
      const fp = new Map(f.pieces.map((p) => [p.code, p]));
      for (const j of s.joins) {
        const ea = fp.get(j.a.piece)!.joined;
        const eb = fp.get(j.b.piece)!.joined;
        // the shorter of two joined edges lies within a few cm of the longer one along its whole length
        const near = (x: Pt[], y: Pt[]) =>
          [0, 0.25, 0.5, 0.75, 1].every((t) => {
            const p = along(x, t);
            return Math.min(...Array.from({ length: 41 }, (_, i) => dist(p, along(y, i / 40)))) < 6;
          });
        const beside = ea.some((a) => eb.some((b) => near(a, b) || near(b, a)));
        expect(beside, `${id} ${j.a.piece} ${j.b.piece}`).toBe(true);
      }
    }
  });

  it("draw two pieces sewn to one longer edge without overlap", () => {
    for (const size of ["110", "152"]) {
      const dd = chartDraft("D4", size);
      const pp = new Map(dd.pieces.map((p) => [p.code, p]));
      const f = stepFigure(
        dd.assembly.find((x) => x.id === "A.collar_place")!,
        pp,
      )!;
      const fr = f.pieces.find((p) => p.code === "D4-A-1")!;
      const bk = f.pieces.find((p) => p.code === "D4-A-2")!;
      for (const a of f.pieces)
        for (const b of f.pieces)
          if (a !== b)
            expect(
              b.outline.some((p) => insidePoly(a.outline, p)),
              `${size} ${a.code} ${b.code}`,
            ).toBe(false);
      expect(fr.joined.length * bk.joined.length, size).toBeGreaterThan(0);
    }
  });

  it("start a later group to the right of the earlier ones, and draw a piece whose join cannot be drawn", () => {
    const s = d.assembly.find((x) => x.id === "G.vest_princess")!;
    const f = stepFigure(s, pieces)!;
    const right = (c: string) => Math.max(...f.pieces.find((p) => p.code === c)!.outline.map((p) => p[0]));
    const left = (c: string) => Math.min(...f.pieces.find((p) => p.code === c)!.outline.map((p) => p[0]));
    const [g1, g2] = [s.joins[0], s.joins[1]].map((j) => [j.a.piece, j.b.piece]);
    expect(Math.min(...g2.map(left))).toBeGreaterThanOrEqual(Math.max(...g1.map(right)) + 3 - 1e-6);
    // a join that names an edge the piece does not have: both pieces are still drawn
    const broken = { ...s, joins: [s.joins[0], { ...s.joins[1], a: { ...s.joins[1].a, edge: "no_such_edge" } }] };
    const fb = stepFigure(broken, pieces)!;
    expect(new Set(fb.pieces.map((p) => p.code))).toEqual(new Set([...g1, ...g2]));
  });

  it("highlight both edges of a seam that joins a piece to itself", () => {
    const f = stepFigure(
      d.assembly.find((x) => x.id === "A.side_and_sleeve")!,
      pieces,
    )!;
    expect(f.pieces.find((p) => p.code === "D4-A-3")!.joined).toHaveLength(2);
  });
});

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function insidePoly(poly: Pt[], [x, y]: Pt): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
