// Types of ML selection (plan section 10.5): the model manifest, prompt points, and the Segmenter interface.
import type { Pt } from "../engine/types";

/** One file of the model manifest. `url` is a path on this site, or an https URL on another host. */
export interface ManifestFile {
  key: "runtime-wasm" | "runtime-mjs" | "encoder" | "decoder";
  url: string;
  bytes: number;
  sha256: string;
}

/** How to feed the model: a SAM-style promptable segmenter (encoder once per image, decoder per set of points). */
export interface ModelInfo {
  id: string;
  name: string;
  licence: string;
  /** The longer image side in the model frame; the image is placed at the top left and padded with zeros. */
  side: number;
  /** Per-channel mean and standard deviation of 0 to 255 RGB values. */
  mean: [number, number, number];
  std: [number, number, number];
  /** Side of each square mask of logits, in the padded frame. */
  grid: number;
  /** Number of masks in the decoder output; each is followed by its score at the end of the output. */
  masks: number;
  io: { image: string; embedding: string; points: string; masks: string };
}

export interface Manifest {
  runtime: { name: string; version: string; licence: string };
  /** Null when this build has no model: the switch is then shown disabled with the reason. */
  model: ModelInfo | null;
  files: ManifestFile[];
}

/** A click on the image: fractions of the image size; `add` false removes an area. */
export interface PromptPoint {
  at: Pt;
  add: boolean;
}

export interface SegmentResult {
  /** Closed outline, fractions of the image size. */
  outline: Pt[];
  /** The model's predicted overlap score for the chosen mask, 0 to 1. */
  score: number;
  /** Area of the outline as a fraction of the image area. */
  area: number;
}

/** Promptable segmenter (plan section 12): the rest of the app sees only this, so the model can be swapped. */
export interface Segmenter {
  /** Encode an image; later `segment` calls with the same key reuse the encoding. Returns the time taken in ms. */
  prepare(key: string, image: Blob): Promise<number>;
  /** Outline of the element the points select, or null when the mask is empty. */
  segment(key: string, points: PromptPoint[]): Promise<SegmentResult | null>;
}
