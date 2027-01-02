// The segmenter model: one encoder run per image, one decoder run per set of prompt points (plan section 10.5).
// The ONNX Runtime module is passed in, so the vision worker (WebAssembly build) and the unit tests (Node build)
// run the same code.
import type * as Ort from "onnxruntime-web";
import { frameSize, modelInput, outlineFromMasks, promptTensor, type Rgba } from "./mask";
import type { ModelInfo, PromptPoint, SegmentResult } from "./types";

type OrtModule = Pick<typeof Ort, "Tensor">;

export class SamModel {
  private embedding: Ort.Tensor | null = null;
  private key = "";
  private frame = { fw: 0, fh: 0 };

  constructor(
    private readonly ort: OrtModule,
    private readonly encoder: Ort.InferenceSession,
    private readonly decoder: Ort.InferenceSession,
    readonly info: ModelInfo,
  ) {}

  /** The key of the image now encoded ("" before the first). */
  get encoded(): string {
    return this.key;
  }

  /** Encode pixels that are already scaled so the longer side is `info.side`. Returns the time in ms. */
  async encode(key: string, px: Rgba): Promise<number> {
    const t0 = performance.now();
    const m = this.info;
    const input = new this.ort.Tensor("float32", modelInput(px, m), [1, 3, m.side, m.side]);
    const out = await this.encoder.run({ [m.io.image]: input });
    this.embedding?.dispose();
    this.embedding = out[m.io.embedding];
    this.key = key;
    this.frame = { fw: px.w, fh: px.h };
    return performance.now() - t0;
  }

  async segment(key: string, points: PromptPoint[]): Promise<SegmentResult | null> {
    if (!this.embedding || key !== this.key) throw new Error("vision.notEncoded");
    if (!points.some((p) => p.add)) return null;
    const m = this.info;
    const { fw, fh } = this.frame;
    const pts = new this.ort.Tensor("float32", promptTensor(points, fw, fh), [1, points.length + 1, 3]);
    const out = await this.decoder.run({ [m.io.embedding]: this.embedding, [m.io.points]: pts });
    const data = out[m.io.masks].data as Float32Array;
    pts.dispose();
    return outlineFromMasks(data, m, fw, fh, points);
  }
}

/** Frame size of an image for `info`, for scaling the pixels before `encode`. */
export const modelFrame = (w: number, h: number, info: ModelInfo) => frameSize(w, h, info.side);
