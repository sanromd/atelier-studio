// Vision worker (plan section 10.5): runs the segmenter with ONNX Runtime Web on WebAssembly, off the main thread.
// It reads every file from the model cache, so after the download it needs no network. The ONNX Runtime glue
// module is loaded from a blob of the cached file; its threads start from that same blob.
import * as Comlink from "comlink";
import * as ort from "onnxruntime-web/wasm";
import { frameSize } from "./mask";
import { SamModel } from "./sam";
import type { ManifestFile, ModelInfo, PromptPoint, SegmentResult } from "./types";

export const CACHE_NAME = "atelier-vision";

let model: SamModel | null = null;
let starting: Promise<SamModel> | null = null;
let setup: { files: ManifestFile[]; info: ModelInfo; threads: number; base: string } | null = null;

async function cached(f: ManifestFile, base: string): Promise<Blob> {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(new URL(f.url, base).href);
  if (!hit) throw new Error("vision.notCached");
  return hit.blob();
}

async function start(): Promise<SamModel> {
  if (!setup) throw new Error("vision.notConfigured");
  const { files, info, threads, base } = setup;
  const byKey = (k: ManifestFile["key"]) => files.find((f) => f.key === k)!;
  const [mjs, wasm, enc, dec] = await Promise.all(
    (["runtime-mjs", "runtime-wasm", "encoder", "decoder"] as const).map((k) => cached(byKey(k), base)),
  );
  ort.env.wasm.wasmPaths = {
    mjs: URL.createObjectURL(new Blob([mjs], { type: "text/javascript" })),
    wasm: URL.createObjectURL(new Blob([wasm], { type: "application/wasm" })),
  };
  ort.env.wasm.numThreads = threads;
  ort.env.wasm.proxy = false;
  const opts: ort.InferenceSession.SessionOptions = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
  const [encoder, decoder] = await Promise.all([
    ort.InferenceSession.create(new Uint8Array(await enc.arrayBuffer()), opts),
    ort.InferenceSession.create(new Uint8Array(await dec.arrayBuffer()), opts),
  ]);
  return new SamModel(ort, encoder, decoder, info);
}

function session(): Promise<SamModel> {
  if (model) return Promise.resolve(model);
  starting ??= start().then(
    (m) => (model = m),
    (e) => {
      starting = null;
      throw e;
    },
  );
  return starting;
}

const api = {
  /** Set the files and model; the session itself starts at the first `encode`. */
  configure(files: ManifestFile[], info: ModelInfo, threads: number, base: string): void {
    setup = { files, info, threads, base };
  },
  /** Encode an image (the bitmap is transferred); returns the time taken in ms. */
  async encode(key: string, image: ImageBitmap): Promise<number> {
    const m = await session();
    const { fw, fh } = frameSize(image.width, image.height, m.info.side);
    const canvas = new OffscreenCanvas(fw, fh);
    const g = canvas.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(image, 0, 0, fw, fh);
    image.close();
    return m.encode(key, { w: fw, h: fh, data: g.getImageData(0, 0, fw, fh).data });
  },
  async segment(key: string, points: PromptPoint[]): Promise<SegmentResult | null> {
    return (await session()).segment(key, points);
  },
};
export type VisionApi = typeof api;

Comlink.expose(api);
