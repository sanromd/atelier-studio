import { describe, expect, it } from "vitest";
import extras from "../../src/data/engine-extras.json";
import { type MeasureFlag, SIZE_STEPS, checkMeasurements, suggestForHeight } from "../../src/model/measurements";
import { engineInput } from "../../src/app/draft";
import { meta } from "./helpers";

const M = meta();
const required = M.measurements.filter((f) => f.required).map((f) => f.key);

interface Warning {
  code: string;
  values: Record<string, unknown>;
}

/** The engine's warning code, as the app's flag code. */
function codeOf(w: Warning): string | null {
  if (w.code === "warn.range") return `measure.outOfRange:${String(w.values.key)}`;
  if (w.code === "warn.waist_chest") return "measure.waistOverChest";
  if (w.code === "warn.hip_waist") return "measure.hipUnderWaist";
  if (w.code === "warn.back_waist") return "measure.backWaistUnusual";
  if (w.code === "warn.estimated") return null; // the app shows estimates as suggestions instead
  throw new Error(`unknown engine warning: ${w.code}`);
}
const key = (f: MeasureFlag) => (f.code === "measure.outOfRange" ? `${f.code}:${f.key}` : f.code);

describe("measurement checks mirror the engine", () => {
  for (const c of extras.check_cases) {
    it(`case height ${c.input.height}`, () => {
      // the engine checks its own estimates too; give the app the same values
      const m = { ...c.input } as Record<string, number>;
      for (const w of c.warnings as Warning[])
        if (w.code === "warn.estimated") m[String(w.values.key)] = Number(w.values.v);
      const want = (c.warnings as Warning[])
        .map(codeOf)
        .filter((x): x is string => !!x)
        .sort();
      const got = checkMeasurements(m, required).map(key).sort();
      expect(got).toEqual(want);
    });
  }
});

describe("size suggestions", () => {
  it("uses the chart row at a chart height, as suggestions", () => {
    const s = suggestForHeight(M, 110);
    expect(s.chest).toMatchObject({ value: 60, source: "table", status: "suggested" });
    expect(s.neck.source).toBe("estimate");
    expect(s.head.source).toBe("estimate");
  });
  it("uses every chart row (92 to 170 cm) and interpolates between them", () => {
    expect(suggestForHeight(M, 116).chest).toMatchObject({ value: 62, source: "table" });
    expect(suggestForHeight(M, 134).chest).toMatchObject({ value: 68, source: "table" });
    const s = suggestForHeight(M, 113);
    expect(s.chest.value).toBeCloseTo(61, 6); // halfway between 60 (110) and 62 (116)
    expect(s.chest.source).toBe("interpolated");
    expect(suggestForHeight(M, 88).chest.source).toBe("extrapolated");
    expect(suggestForHeight(M, 176).chest.source).toBe("extrapolated");
  });
  it("offers 104 to 140 cm in 6 cm steps", () => {
    expect(SIZE_STEPS).toEqual([104, 110, 116, 122, 128, 134, 140]);
  });
  it("flags a large change since the last saved values", () => {
    const flags = checkMeasurements({ ...M.standard["110"], chest: 70 }, required, {
      date: "2026-06-01",
      values: M.standard["110"],
    });
    expect(flags.map((f) => f.code)).toContain("measure.bigChange");
  });
  it("sends unconfirmed estimates of neck, upper arm, wrist, and head to the engine as missing", () => {
    const values = suggestForHeight(M, 110);
    const { m, missing } = engineInput({ id: "a", label: "A", values, history: [] }, M);
    expect(missing).toEqual([]);
    expect(Object.keys(m).sort()).toEqual(required.slice().sort());
  });
});
