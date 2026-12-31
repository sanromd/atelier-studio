// The app's view of the engine answer: codes rendered as English, structured records passed through.
import { describe, expect, it } from "vitest";
import { chartDraft, meta } from "./helpers";

describe("engine answer in the app", () => {
  const d = chartDraft("D4", "110");
  const by = new Map(d.pieces.map((p) => [p.code, p]));

  it("renders piece texts from codes", () => {
    const f = by.get("D4-A-1")!;
    expect(f.name).toBe("Blouse front");
    expect(f.cut).toBe("Cut 1 on fold");
    expect(f.sa).toBe("SA 1 cm; neck 0.6; side 1.5; hem 2");
    expect(by.get("D4-B-1")!.labels.map((l) => l.text)).toContain("Hang 24 h before levelling the hem (bias drop)");
  });

  it("keeps notch kinds and the matching notch on the joined edge", () => {
    const back = by.get("D4-A-2")!.edges.find((e) => e.name === "armhole")!;
    expect(back.notchGroups).toEqual([expect.objectContaining({ kind: "double", mate: "D4-A-3.cap_back.1" })]);
    expect(back.notches).toHaveLength(2);
  });

  it("names the seam type of each edge", () => {
    const side = by.get("D4-A-1")!.edges.find((e) => e.name === "side")!;
    expect(side.seam).toBe("french");
    expect(side.seamName).toBe("French seam");
  });

  it("has the ease table, fabric widths, and assembly steps", () => {
    expect(d.ease.find((e) => e.garment === "Gorset" && e.location === "Chest")).toMatchObject({ ease: 7 });
    expect(d.fabrics.every((f) => f.width_source === "guess")).toBe(true);
    expect(d.assembly.map((a) => a.garment)).toContain("G");
    expect(d.assembly[0].text).toMatch(/^Wash and dry/);
    expect(d.assembly.map((a) => a.n)).toEqual(d.assembly.map((_, i) => i + 1));
    const sleeve = d.assembly.find((a) => a.id === "A.set_sleeve")!;
    expect(sleeve.joins[0].notches[0]).toMatchObject({ id: "D4-A-3.cap_front.1", mate: "D4-A-1.armhole.1" });
    expect(d.assemblyChecks.every((c) => c.ok)).toBe(true);
  });

  it("has the seam checks, the tolerance stack-up, the flat, and the spec", () => {
    expect(d.seamChecks.length).toBeGreaterThan(0);
    expect(d.seamChecks.every((c) => c.ok)).toBe(true);
    expect(d.tolerances.find((r) => r.measure === "chest" && r.basis === "rss")).toBeTruthy();
    expect(d.tolerances.every((r) => r.ok)).toBe(true);
    expect(d.flat.shapes.some((x) => x.kind === "body")).toBe(true);
    expect(d.spec.garments.map((g) => g.code)).toEqual(["A", "G", "B", "P"]);
  });

  it("reports where each measurement came from", () => {
    expect(d.measurements.chest).toMatchObject({ value: 60, source: "size_table", label: "Chest" });
    expect(d.measurements.neck.source).toBe("estimate");
  });

  it("gives every chart row with estimates in the meta", () => {
    const m = meta();
    expect(Object.keys(m.standard)).toHaveLength(14);
    expect(m.standard["110"]).toMatchObject({ height: 110, chest: 60, neck: 27.2 });
    expect(m.seamFinishes[0].garment).toBe("Blouse");
  });
});
