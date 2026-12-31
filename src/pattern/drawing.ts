// A pattern piece as a list of drawing primitives in cm. The same list is rendered to screen SVG,
// true-size SVG files, and PDF pages, so every output shows the same lines.
import type { Piece, Pt } from "../engine/types";
import { centroid } from "./geometry";

export type LineKind = "cut" | "sew" | "fold" | "place" | "gather" | "adjust" | "grain" | "notch";

export interface Stroke {
  color: string;
  /** Line width in mm on paper. */
  widthMm: number;
  /** Dash pattern in mm. */
  dashMm?: number[];
  fill?: string;
}

export const STYLES: Record<LineKind, Stroke> = {
  cut: { color: "#111111", widthMm: 0.5, fill: "#f6f2e8" },
  sew: { color: "#444444", widthMm: 0.3, dashMm: [3, 2] },
  fold: { color: "#1a5fb4", widthMm: 0.5, dashMm: [8, 2, 1.5, 2] },
  place: { color: "#a51d2d", widthMm: 0.35, dashMm: [1, 1.5] },
  gather: { color: "#26a269", widthMm: 0.35, dashMm: [4, 1, 1, 1] },
  adjust: { color: "#7a4b00", widthMm: 0.35 },
  grain: { color: "#111111", widthMm: 0.4 },
  notch: { color: "#111111", widthMm: 0.5 },
};

export type Shape =
  | { type: "path"; kind: LineKind; pts: Pt[]; closed?: boolean }
  | { type: "circle"; kind: LineKind; c: Pt; r: number }
  | {
      type: "text";
      at: Pt;
      size: number;
      text: string;
      bold?: boolean;
      color?: string;
      anchor?: "start" | "middle" | "end";
    };

export interface LabelText {
  /** Text lines of the label block, first line in bold. */
  lines: string[];
}

function arrowHead(tip: Pt, base: Pt, h: number): Pt[] {
  const ang = Math.atan2(tip[1] - base[1], tip[0] - base[0]);
  return [
    [tip[0] - h * Math.cos(ang - 0.4), tip[1] - h * Math.sin(ang - 0.4)],
    tip,
    [tip[0] - h * Math.cos(ang + 0.4), tip[1] - h * Math.sin(ang + 0.4)],
  ];
}

const LINE_KINDS = new Set<LineKind>(["fold", "place", "gather", "adjust"]);

/** Lines, marks, and texts of one piece. `label` is the block printed inside the piece. */
export function pieceShapes(p: Piece, label: LabelText, opts: { sewing?: boolean; placement?: boolean } = {}): Shape[] {
  const sewing = opts.sewing ?? true;
  const placement = opts.placement ?? true;
  const out: Shape[] = [{ type: "path", kind: "cut", pts: p.outline, closed: true }];
  for (const e of p.edges) {
    if (e.fold) out.push({ type: "path", kind: "fold", pts: e.pts });
    else if (sewing) out.push({ type: "path", kind: "sew", pts: e.pts });
    const s = Math.max(e.sa, 0.6);
    for (const [x, y, nx, ny] of e.notches)
      out.push({
        type: "path",
        kind: "notch",
        pts: [
          [x - nx * s, y - ny * s],
          [x + nx * s, y + ny * s],
        ],
      });
  }
  for (const l of p.lines) {
    if (l.style === "place" && !placement) continue;
    out.push({ type: "path", kind: LINE_KINDS.has(l.style as LineKind) ? (l.style as LineKind) : "place", pts: l.pts });
  }
  if (p.grain) {
    const [a, b] = p.grain;
    out.push({ type: "path", kind: "grain", pts: [a, b] });
    out.push({ type: "path", kind: "grain", pts: arrowHead(b, a, 0.8) });
    out.push({ type: "path", kind: "grain", pts: arrowHead(a, b, 0.8) });
  }
  for (const m of p.marks) {
    if (m.kind === "buttonhole") {
      // horizontal, at its drafted length (12 mm when the engine gives none), with bar ends
      const h = (m.length ?? 1.2) / 2;
      out.push({
        type: "path",
        kind: "grain",
        pts: [
          [m.x - h, m.y],
          [m.x + h, m.y],
        ],
      });
      for (const x of [m.x - h, m.x + h])
        out.push({
          type: "path",
          kind: "grain",
          pts: [
            [x, m.y - 0.15],
            [x, m.y + 0.15],
          ],
        });
    } else if (m.kind === "dot") out.push({ type: "circle", kind: "grain", c: [m.x, m.y], r: (m.diameter ?? 1.1) / 2 });
    else out.push({ type: "circle", kind: "grain", c: [m.x, m.y], r: m.kind === "button" ? 0.3 : 0.16 });
  }
  const [x0, , x1] = p.bounds;
  const c = centroid(p.outline);
  const longest = Math.max(...label.lines.map((t) => t.length), 1);
  const fs = Math.max(0.25, Math.min(0.8, ((x1 - x0) * 0.85) / (0.58 * longest)));
  label.lines.forEach((text, i) =>
    out.push({ type: "text", at: [c[0], c[1] + (i - 1) * fs * 1.25], size: fs, text, bold: i === 0 }),
  );
  for (const l of p.labels) out.push({ type: "text", at: [l.x, l.y], size: l.size, text: l.text, color: "#333333" });
  return out;
}
