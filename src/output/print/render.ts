// Draw a page model through a sink (SVG text or PDF operators), so both outputs are the same drawing.
import { tx } from "../../i18n";
import type { Pt } from "../../engine/types";
import type { Place, Box } from "../../pattern/geometry";
import { STYLES, type LineKind, type Shape, type Stroke } from "../../pattern/drawing";
import { esc } from "../../pattern/svg";
import { HEADER, SQUARE } from "./layout";
import type { PageModel } from "./pages";

/** Affine matrix [a, b, c, d, e, f] of a placement: x' = a x + c y + e, y' = b x + d y + f. */
export function placeMatrix(v: Place): number[] {
  const r = (v.rot * Math.PI) / 180;
  const m = v.mirror ? -1 : 1;
  return [Math.cos(r) * m, Math.sin(r) * m, -Math.sin(r), Math.cos(r), v.tx, v.ty];
}

export interface Sink {
  begin(w: number, h: number): void;
  push(matrix?: number[], clip?: Box): void;
  pop(): void;
  path(pts: Pt[], closed: boolean, st: Stroke): void;
  circle(c: Pt, r: number, st: Stroke): void;
  text(s: Extract<Shape, { type: "text" }>): void;
  end(): void;
}

export function drawShapes(sink: Sink, shapes: Shape[]): void {
  for (const s of shapes) {
    if (s.type === "text") sink.text(s);
    else if (s.type === "circle") sink.circle(s.c, s.r, STYLES[s.kind]);
    else sink.path(s.pts, !!s.closed, STYLES[s.kind]);
  }
}

const LEGEND: [LineKind, string][] = [
  ["cut", "legend.cut"],
  ["sew", "legend.sew"],
  ["fold", "legend.fold"],
  ["place", "legend.place"],
  ["gather", "legend.gather"],
  ["adjust", "legend.adjust"],
];

function testSquareShapes([x, y]: Pt): Shape[] {
  return [
    {
      type: "path",
      kind: "grain",
      pts: [
        [x, y],
        [x + SQUARE, y],
        [x + SQUARE, y + SQUARE],
        [x, y + SQUARE],
      ],
      closed: true,
    },
    { type: "text", at: [x + SQUARE / 2, y + SQUARE / 2], size: 0.5, text: tx("print.testSquare"), bold: true },
    { type: "text", at: [x + SQUARE / 2, y + SQUARE / 2 + 0.7], size: 0.35, text: tx("print.at100") },
  ];
}

function scaleBarShapes([x, y]: Pt): Shape[] {
  const out: Shape[] = [
    {
      type: "path",
      kind: "grain",
      pts: [
        [x, y],
        [x + 10, y],
      ],
    },
  ];
  for (let i = 0; i <= 10; i++)
    out.push({
      type: "path",
      kind: "grain",
      pts: [
        [x + i, y],
        [x + i, y - (i % 5 ? 0.25 : 0.5)],
      ],
    });
  out.push({ type: "text", at: [x + 10.3, y], size: 0.3, text: tx("print.scaleBar"), anchor: "start" });
  return out;
}

function legendShapes(pg: PageModel): Shape[] {
  const g = pg.geometry;
  const x0 = g.margin + 13;
  const avail = g.w - g.margin - x0;
  if (avail < 6) return [];
  const per = Math.max(1, Math.min(LEGEND.length, Math.floor(avail / 3)));
  const out: Shape[] = [];
  LEGEND.forEach(([kind, key], i) => {
    const col = i % per;
    const row = Math.floor(i / per);
    if (row > 1) return;
    const x = x0 + col * 3;
    const y = g.h - g.margin - 0.95 + row * 0.5;
    out.push({
      type: "path",
      kind,
      pts: [
        [x, y - 0.1],
        [x + 0.8, y - 0.1],
      ],
    });
    out.push({ type: "text", at: [x + 0.95, y], size: 0.25, text: tx(key), anchor: "start" });
  });
  return out;
}

function headerShapes(pg: PageModel): Shape[] {
  const g = pg.geometry;
  const x = g.margin;
  const y = g.margin;
  const maxChars = Math.floor((g.w - 2 * g.margin) / 0.15);
  const list = pg.pieces.join("; ");
  return [
    { type: "text", at: [x, y + 0.4], size: 0.4, text: pg.header[0], bold: true, anchor: "start" },
    { type: "text", at: [x, y + 0.75], size: 0.3, text: pg.header[1], anchor: "start" },
    {
      type: "text",
      at: [x, y + 1.05],
      size: 0.25,
      text: list.length > maxChars ? list.slice(0, maxChars - 1) + "…" : list,
      anchor: "start",
    },
    // the "measurement not confirmed" flag goes on every page (plan section 5.5); it is never hidden
    ...(pg.warning
      ? [
          {
            type: "text" as const,
            at: [x, y + HEADER - 0.13] as [number, number],
            size: 0.28,
            text:
              pg.warning.length > maxChars * 0.9
                ? pg.warning.slice(0, Math.floor(maxChars * 0.9) - 1) + "…"
                : pg.warning,
            bold: true,
            color: "#a51d2d",
            anchor: "start" as const,
          },
        ]
      : []),
  ];
}

export function renderPage(pg: PageModel, sink: Sink): void {
  const g = pg.geometry;
  sink.begin(g.w, g.h);
  for (const it of pg.items) {
    sink.push(undefined, it.clip);
    sink.push(placeMatrix(it.place));
    drawShapes(sink, it.shapes);
    sink.pop();
    sink.pop();
  }
  drawShapes(sink, pg.decor);
  drawShapes(sink, headerShapes(pg));
  if (pg.testSquare) drawShapes(sink, testSquareShapes(pg.testSquare));
  drawShapes(sink, scaleBarShapes(pg.scaleBar));
  if (pg.legend) drawShapes(sink, legendShapes(pg));
  sink.end();
}

// ------------------------------------------------------------------ SVG sink (print pages: no fills, to save ink)
const n = (v: number): string => (Math.round(v * 10000) / 10000).toString();
const strokeAttrs = (st: Stroke) =>
  `stroke="${st.color}" stroke-width="${n(st.widthMm / 10)}"` +
  (st.dashMm ? ` stroke-dasharray="${st.dashMm.map((d) => n(d / 10)).join(",")}"` : "");

export function pageSvg(pg: PageModel): string {
  const out: string[] = [];
  let clipId = 0;
  const sink: Sink = {
    begin(w, h) {
      out.push(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w * 10)}mm" height="${n(h * 10)}mm" viewBox="0 0 ${n(w)} ${n(h)}">` +
          `<rect width="${n(w)}" height="${n(h)}" fill="white"/>`,
      );
    },
    push(m, clip) {
      if (clip) {
        clipId++;
        out.push(
          `<clipPath id="c${clipId}"><rect x="${n(clip[0])}" y="${n(clip[1])}" width="${n(clip[2] - clip[0])}" height="${n(clip[3] - clip[1])}"/></clipPath><g clip-path="url(#c${clipId})">`,
        );
      } else if (m) out.push(`<g transform="matrix(${m.map(n).join(" ")})">`);
      else out.push("<g>");
    },
    pop: () => out.push("</g>"),
    path: (pts, closed, st) =>
      out.push(
        `<path d="M${pts.map((p) => `${n(p[0])},${n(p[1])}`).join("L")}${closed ? "Z" : ""}" fill="none" ${strokeAttrs(st)}/>`,
      ),
    circle: (c, r, st) =>
      out.push(`<circle cx="${n(c[0])}" cy="${n(c[1])}" r="${n(r)}" fill="none" ${strokeAttrs(st)}/>`),
    text: (s) =>
      out.push(
        `<text x="${n(s.at[0])}" y="${n(s.at[1])}" font-size="${n(s.size)}" text-anchor="${s.anchor ?? "middle"}" font-family="Helvetica, Arial, sans-serif"${s.bold ? ' font-weight="bold"' : ""}${s.color ? ` fill="${s.color}"` : ""}>${esc(s.text)}</text>`,
      ),
    end: () => out.push("</svg>"),
  };
  renderPage(pg, sink);
  return out.join("");
}
