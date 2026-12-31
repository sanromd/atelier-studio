// Garment colours of the flat: the project's palette swatches in order (confirmed ones first), then neutral tones.
import type { Flat } from "../engine/types";
import type { Swatch } from "../model/project";

const NEUTRAL = ["#e9e4da", "#c9d3dc", "#d8cbbd", "#bfcbbf", "#e2d3d8", "#cfc7b0"];

/** Fill colour per garment code. */
export function garmentColours(flat: Flat, palette: Swatch[]): Record<string, string> {
  const codes = [...new Set(flat.shapes.filter((s) => s.kind === "body").map((s) => s.garment))];
  const swatches = [
    ...palette.filter((s) => s.status === "confirmed"),
    ...palette.filter((s) => s.status !== "confirmed"),
  ];
  return Object.fromEntries(codes.map((c, i) => [c, swatches[i]?.hex ?? NEUTRAL[i % NEUTRAL.length]]));
}
