import { describe, expect, it } from "vitest";
import extras from "../../src/data/engine-extras.json";
import { type MeasureFlag, SIZE_STEPS, checkMeasurements, suggestForHeight } from "../../src/model/measurements";
import { engineInput } from "../../src/app/draft";
import { meta } from "./helpers";

const M = meta();
const required = M.measurements.filter((f) => f.required).map((f) => f.key);

/** The engine's warning text, as a code (the engine still returns English text; engine work E1 adds codes). */
function codeOf(w: string): string | null {
  if (/ is outside /.test(w)) return `measure.outOfRange:${w.split(" = ")[0]}`;
  if (/^Waist is larger than chest/.test(w)) return "measure.waistOverChest";
  if (/^Hip is smaller than waist/.test(w)) return "measure.hipUnderWaist";
  if (/^Back waist length is unusual/.test(w)) return "measure.backWaistUnusual";
  if (/ is estimated from /.test(w)) return null; // the app shows estimates as suggestions instead
  throw new Error(`unknown engine warning: ${w}`);
}
const key = (f: MeasureFlag) => (f.code === "measure.outOfRange" ? `${f.code}:${f.key}` : f.code);

describe("measurement checks mirror the engine", () => {
  for (const c of extras.check_cases) {
    it(`case height ${c.input.height}`, () => {
      // the engine checks its own estimates too; give the app the same values
      const m = { ...c.input } as Record<string, number>;
      for (const w of c.warnings) {
        const est = /^(\w+) is estimated from the \w+ \(([\d.]+) cm\)/.exec(w);
        if (est) m[est[1]] = parseFloat(est[2]);
      }
      const want = c.warnings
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
  it("interpolates between chart heights and marks it", () => {
    const s = suggestForHeight(M, 116);
    expect(s.chest.value).toBeCloseTo(62, 6); // halfway between 60 (110) and 64 (122)
    expect(s.chest.source).toBe("interpolated");
    expect(suggestForHeight(M, 104).chest.source).toBe("extrapolated");
    expect(suggestForHeight(M, 134).chest.source).toBe("interpolated");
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
