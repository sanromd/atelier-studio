import { describe, expect, it } from "vitest";
import type { Pt } from "../../src/engine/types";
import { inside, meanHex, pixelList, polyArea, simplify, simplifyClosed } from "../../src/board/pixels";

describe("marker geometry and pixel reads", () => {
  const circle: Pt[] = Array.from({ length: 200 }, (_, i) => [
    0.5 + 0.3 * Math.cos((i * 2 * Math.PI) / 200),
    0.5 + 0.3 * Math.sin((i * 2 * Math.PI) / 200),
  ]);

  it("keeps a freehand lasso closed and close to its shape when it simplifies it", () => {
    const s = simplifyClosed(circle, 0.002);
    expect(s.length).toBeGreaterThan(12);
    expect(s.length).toBeLessThan(80);
    expect(Math.abs(polyArea(s) - Math.PI * 0.09) / (Math.PI * 0.09)).toBeLessThan(0.02);
  });

  it("simplifies a straight run to its ends", () => {
    const line: Pt[] = Array.from({ length: 11 }, (_, i) => [i / 10, 0.2]);
    expect(simplify(line, 0.001)).toEqual([
      [0, 0.2],
      [1, 0.2],
    ]);
  });

  it("averages the colour inside a region only", () => {
    // 4 x 2 image: left half red, right half green
    const w = 4;
    const h = 2;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) data.set(x < 2 ? [164, 22, 26, 255] : [30, 123, 74, 255], (y * w + x) * 4);
    const left: Pt[] = [
      [0, 0],
      [0.5, 0],
      [0.5, 1],
      [0, 1],
    ];
    expect(inside([0.25, 0.5], left)).toBe(true);
    expect(inside([0.75, 0.5], left)).toBe(false);
    expect(meanHex(pixelList({ w, h, data }, left))).toBe("#a4161a");
    expect(pixelList({ w, h, data })).toHaveLength(8);
  });
});
