// ML selection (plan section 10.5): model input, prompt points, mask to outline, and the fixture model end to end
// on the Node build of ONNX Runtime.
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import * as ort from "onnxruntime-web";
import {
  chosenPart,
  components,
  frameSize,
  loopArea,
  modelInput,
  outlineFromMasks,
  pickMask,
  promptTensor,
  simplifyLoop,
  trace,
  type Rgba,
} from "../../src/vision/mask";
import { SamModel } from "../../src/vision/sam";
import type { ModelInfo } from "../../src/vision/types";

const FIX = "tests/fixtures/vision";
const info = JSON.parse(fs.readFileSync(`${FIX}/model.json`, "utf8")) as ModelInfo;

/** Light image with dark rectangles [x0, y0, x1, y1] in pixels. */
function picture(w: number, h: number, dark: [number, number, number, number][]): Rgba {
  const data = new Uint8ClampedArray(w * h * 4).fill(235);
  for (const [x0, y0, x1, y1] of dark)
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set([20, 20, 20, 255], (y * w + x) * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return { w, h, data };
}

describe("model input and prompts", () => {
  it("places the scaled image at the top left, normalised, with zero padding", () => {
    const px = picture(4, 2, [[0, 0, 1, 1]]);
    const m = { side: 4, mean: info.mean, std: info.std };
    const x = modelInput(px, m);
    expect(x.length).toBe(3 * 16);
    expect(x[0]).toBeCloseTo((20 - 123.675) / 58.395, 5);
    expect(x[1]).toBeCloseTo((235 - 123.675) / 58.395, 5);
    expect(x[2 * 4]).toBe(0); // row 2 is padding
    expect(x[16]).toBeCloseTo((20 - 116.28) / 57.12, 5); // channel G
  });
  it("scales the longer side to the model side", () => {
    expect(frameSize(2000, 1000, 1024)).toEqual({ fw: 1024, fh: 512, scale: 0.512 });
    expect(frameSize(300, 600, 1024)).toEqual({ fw: 512, fh: 1024, scale: 1024 / 600 });
  });
  it("writes points in the frame with labels and the padding point", () => {
    const p = promptTensor(
      [
        { at: [0.5, 0.25], add: true },
        { at: [0, 1], add: false },
      ],
      1000,
      400,
    );
    expect([...p]).toEqual([500, 100, 1, 0, 400, 0, 0, 0, -1]);
  });
  it("uses mask 0 for several points and the best scored single-point mask otherwise", () => {
    const out = new Float32Array(4 * 4 + 4);
    out.set([0.5, 0.6, 0.95, 0.7], 16);
    const m = { grid: 2, masks: 4 };
    expect(pickMask(out, m, 1)).toEqual({ k: 2, score: out[18] });
    expect(pickMask(out, m, 2).k).toBe(0);
  });
});

describe("mask to outline", () => {
  const grid = (rows: string[]) => {
    const h = rows.length;
    const w = rows[0].length;
    const on = new Uint8Array(w * h);
    rows.forEach((r, y) => [...r].forEach((c, x) => (on[y * w + x] = c === "#" ? 1 : 0)));
    return { w, h, on };
  };
  it("labels parts and keeps the clicked one, or the largest", () => {
    const { w, h, on } = grid(["##....", "##..##", "....##", "....##"]);
    const { label, sizes } = components(on, w, h);
    expect(sizes.slice(1).sort()).toEqual([4, 6]);
    const small = label[0];
    expect(chosenPart(label, sizes, w, h, [{ at: [0.1, 0.1], add: true }])).toBe(small);
    expect(chosenPart(label, sizes, w, h, [{ at: [0.6, 0.1], add: true }])).not.toBe(small);
    expect(sizes[chosenPart(label, sizes, w, h, [{ at: [0.5, 0.9], add: true }])]).toBe(6);
  });
  it("traces the outer boundary of a part, ignoring holes", () => {
    const { w, h, on } = grid(["......", ".####.", ".#..#.", ".####.", "......"]);
    const { label } = components(on, w, h);
    const loop = trace(label, w, h, label[1 * w + 1]);
    expect(loop.length).toBe(10);
    expect(new Set(loop.map(([x, y]) => `${x},${y}`)).size).toBe(10);
    const corners = simplifyLoop(loop, 0.5);
    expect(corners).toHaveLength(4);
  });
  it("traces a one-cell part and an L shape", () => {
    const one = grid(["...", ".#.", "..."]);
    expect(trace(components(one.on, 3, 3).label, 3, 3, 1)).toEqual([[1, 1]]);
    const l = grid(["#..", "#..", "###"]);
    // a one-cell-wide part is walked out and back, so inner cells come twice
    const loop = trace(components(l.on, 3, 3).label, 3, 3, 1);
    expect(new Set(loop.map(([x, y]) => `${x},${y}`)).size).toBe(5);
    expect(loop).toHaveLength(7);
  });
  it("turns a square mask into a square outline in image fractions", () => {
    const g = 16;
    const out = new Float32Array(g * g * 4 + 4).fill(-1);
    out.set([0.1, 0.9, 0.2, 0.2], g * g * 4);
    for (let y = 2; y < 6; y++) for (let x = 2; x < 6; x++) out[g * g + y * g + x] = 1; // mask 1
    const m = { grid: g, side: 64, masks: 4 };
    // image 64 x 32: frame 64 x 32, so the grid rows 0 to 7 cover the image
    const r = outlineFromMasks(out, m, 64, 32, [{ at: [0.25, 0.5], add: true }])!;
    expect(r.score).toBeCloseTo(0.9, 5);
    const xs = r.outline.map((p) => p[0]);
    const ys = r.outline.map((p) => p[1]);
    expect(Math.min(...xs)).toBeGreaterThan(0.1);
    expect(Math.max(...xs)).toBeLessThan(0.4);
    expect(Math.min(...ys)).toBeGreaterThan(0.2);
    expect(Math.max(...ys)).toBeLessThan(0.8);
    expect(r.area).toBeCloseTo(loopArea(r.outline), 10);
  });
  it("returns null for an empty mask", () => {
    const out = new Float32Array(16 * 16 * 4 + 4).fill(-1);
    expect(outlineFromMasks(out, { grid: 16, side: 64, masks: 4 }, 64, 64, [{ at: [0.5, 0.5], add: true }])).toBeNull();
  });
});

describe("fixture model on ONNX Runtime", async () => {
  const enc = await ort.InferenceSession.create(`${FIX}/encoder.onnx`);
  const dec = await ort.InferenceSession.create(`${FIX}/decoder.onnx`);
  const sam = new SamModel(ort, enc, dec, info);
  // 1024 x 512 picture with two dark squares: [128, 128, 384, 384] and [640, 128, 896, 384]
  const px = picture(1024, 512, [
    [128, 128, 384, 384],
    [640, 128, 896, 384],
  ]);

  it("selects the clicked square, and the other one for the other click", async () => {
    await sam.encode("a", px);
    const left = (await sam.segment("a", [{ at: [0.25, 0.5], add: true }]))!;
    const right = (await sam.segment("a", [{ at: [0.75, 0.5], add: true }]))!;
    for (const [r, x0] of [
      [left, 0.125],
      [right, 0.625],
    ] as const) {
      const xs = r.outline.map((p) => p[0]);
      const ys = r.outline.map((p) => p[1]);
      expect(Math.min(...xs)).toBeCloseTo(x0, 1);
      expect(Math.max(...xs)).toBeCloseTo(x0 + 0.25, 1);
      expect(Math.min(...ys)).toBeCloseTo(0.25, 1);
      expect(Math.max(...ys)).toBeCloseTo(0.75, 1);
      expect(r.area).toBeGreaterThan(0.11);
      expect(r.area).toBeLessThan(0.14);
    }
    expect(left.score).toBeCloseTo(0.9, 5);
  });
  it("needs the image encoded and at least one add point", async () => {
    await expect(sam.segment("other", [{ at: [0.5, 0.5], add: true }])).rejects.toThrow("vision.notEncoded");
    expect(await sam.segment("a", [{ at: [0.25, 0.5], add: false }])).toBeNull();
  });
});

describe("served model (vision/models/mobilesam) on ONNX Runtime", async () => {
  const cfg = JSON.parse(fs.readFileSync("tools/vision-model.json", "utf8")).model as ModelInfo & {
    files: { encoder: string; decoder: string };
  };
  const enc = await ort.InferenceSession.create(cfg.files.encoder);
  const dec = await ort.InferenceSession.create(cfg.files.decoder);
  const sam = new SamModel(ort, enc, dec, cfg);

  it("selects a dark square on a light ground with one click", async () => {
    // 1024 x 768 picture, dark square [300, 200, 700, 600]
    await sam.encode("sq", picture(1024, 768, [[300, 200, 700, 600]]));
    const r = (await sam.segment("sq", [{ at: [0.5, 0.52], add: true }]))!;
    expect(r).not.toBeNull();
    const xs = r.outline.map((p) => p[0]);
    const ys = r.outline.map((p) => p[1]);
    expect(Math.min(...xs)).toBeCloseTo(300 / 1024, 1);
    expect(Math.max(...xs)).toBeCloseTo(700 / 1024, 1);
    expect(Math.min(...ys)).toBeCloseTo(200 / 768, 1);
    expect(Math.max(...ys)).toBeCloseTo(600 / 768, 1);
    // the square is 0.203 of the picture
    expect(r.area).toBeGreaterThan(0.17);
    expect(r.area).toBeLessThan(0.23);
  });
});
