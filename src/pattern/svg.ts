// SVG text output at true size: 1 SVG unit = 1 cm; width and height are given in mm.
import { tx } from "../i18n";
import type { Piece, Pt } from "../engine/types";
import { STYLES, type Shape } from "./drawing";

export const esc = (t: string): string => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const n = (v: number): string => (Math.round(v * 1000) / 1000).toString();
const ptsAttr = (pts: Pt[]) => "M" + pts.map((p) => `${n(p[0])},${n(p[1])}`).join("L");

/** SVG elements for a shape list, coordinates in cm. */
export function shapesSvg(shapes: Shape[]): string {
  const out: string[] = [];
  for (const s of shapes) {
    if (s.type === "text") {
      out.push(
        `<text x="${n(s.at[0])}" y="${n(s.at[1])}" font-size="${n(s.size)}" text-anchor="${s.anchor ?? "middle"}" ` +
          `font-family="DejaVu Sans, Helvetica, Arial, sans-serif"${s.bold ? ' font-weight="bold"' : ""}` +
          `${s.color ? ` fill="${s.color}"` : ""}>${esc(s.text)}</text>`,
      );
      continue;
    }
    const st = STYLES[s.kind];
    const stroke =
      `stroke="${st.color}" stroke-width="${n(st.widthMm / 10)}"` +
      (st.dashMm ? ` stroke-dasharray="${st.dashMm.map((d) => n(d / 10)).join(",")}"` : "");
    if (s.type === "circle")
      out.push(`<circle cx="${n(s.c[0])}" cy="${n(s.c[1])}" r="${n(s.r)}" fill="none" ${stroke}/>`);
    else
      out.push(
        `<path d="${ptsAttr(s.pts)}${s.closed ? "Z" : ""}" fill="${s.closed && st.fill ? st.fill : "none"}" ${stroke}/>`,
      );
  }
  return out.join("");
}

/** 10 cm x 10 cm test square with its top-left corner at (x, y) cm. */
export function testSquareSvg(x: number, y: number): string {
  return (
    `<rect x="${n(x)}" y="${n(y)}" width="10" height="10" fill="none" stroke="#111" stroke-width="0.03"/>` +
    `<text x="${n(x + 5)}" y="${n(y + 5)}" font-size="0.55" text-anchor="middle" font-family="DejaVu Sans, sans-serif">${esc(tx("print.testSquare"))}</text>` +
    `<text x="${n(x + 5)}" y="${n(y + 5.8)}" font-size="0.4" text-anchor="middle" font-family="DejaVu Sans, sans-serif">${esc(tx("print.at100"))}</text>`
  );
}

/** 10 cm scale bar with 1 cm ticks, starting at (x, y) cm. */
export function scaleBarSvg(x: number, y: number): string {
  const ticks: string[] = [];
  for (let i = 0; i <= 10; i++) {
    const h = i % 5 === 0 ? 0.5 : 0.25;
    ticks.push(`<path d="M${n(x + i)},${n(y)}L${n(x + i)},${n(y - h)}" stroke="#111" stroke-width="0.02"/>`);
  }
  return (
    `<path d="M${n(x)},${n(y)}L${n(x + 10)},${n(y)}" stroke="#111" stroke-width="0.03"/>` +
    ticks.join("") +
    `<text x="${n(x + 10.3)}" y="${n(y)}" font-size="0.35" font-family="DejaVu Sans, sans-serif">${esc(tx("print.scaleBar"))}</text>`
  );
}

export function svgDocument(widthCm: number, heightCm: number, body: string, origin: Pt = [0, 0]): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(widthCm * 10)}mm" height="${n(heightCm * 10)}mm" ` +
    `viewBox="${n(origin[0])} ${n(origin[1])} ${n(widthCm)} ${n(heightCm)}">` +
    `<rect x="${n(origin[0])}" y="${n(origin[1])}" width="${n(widthCm)}" height="${n(heightCm)}" fill="white"/>${body}</svg>`
  );
}

/** One piece at true size with a test square beside it. */
export function pieceFileSvg(p: Piece, shapes: Shape[]): string {
  const [x0, y0, x1, y1] = p.bounds;
  const m = 2;
  const W = x1 - x0 + 2 * m + 12;
  const H = Math.max(y1 - y0 + 2 * m, 14);
  return svgDocument(W, H, shapesSvg(shapes) + testSquareSvg(x1 + m, y0), [x0 - m, y0 - m]);
}

export function downloadText(name: string, text: string, type: string): void {
  downloadBlob(name, new Blob([text], { type }));
}

export function downloadBlob(name: string, blob: Blob): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
