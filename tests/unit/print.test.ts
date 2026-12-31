import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import "../../src/i18n";
import type { Piece, Pt } from "../../src/engine/types";
import { type Box, area, bounds, circlePoints, clipToBox, placeMap } from "../../src/pattern/geometry";
import { pieceShapes } from "../../src/pattern/drawing";
import {
  boxW,
  boxH,
  fitRotation,
  isRectangle,
  planJob,
  sheetIssues,
  tileBox,
  tileName,
  tilePlace,
  type Plan,
} from "../../src/output/print/layout";
import { buildPages } from "../../src/output/print/pages";
import { buildPdf, PT_PER_CM } from "../../src/output/print/pdf";
import { pageSvg } from "../../src/output/print/render";
import { ISO_PAGES } from "../../src/output/print/settings";
import { chartDraft } from "./helpers";

const SIZES: [string, number, number][] = [
  ["A4", ...ISO_PAGES.A4],
  ["A3", ...ISO_PAGES.A3],
  ["A0", ...ISO_PAGES.A0],
  ["custom 91.4 x 150", 91.4, 150],
];

function plan(pieces: Piece[], w: number, h: number, dims: string[] = []): Plan {
  return planJob({
    pieces,
    pageW: w,
    pageH: h,
    orientation: "auto",
    margin: 1,
    overlap: 1,
    gap: 1,
    dims: new Set(dims),
  });
}

/** Dense samples along a closed outline (every 2 mm or closer). */
function samples(poly: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

const inside = (p: Pt, b: Box, tol = 1e-6) =>
  p[0] >= b[0] - tol && p[0] <= b[2] + tol && p[1] >= b[1] - tol && p[1] <= b[3] + tol;

describe("print layout at 1:1", () => {
  const d = chartDraft("D1", "152");
  const byCode = new Map(d.pieces.map((p) => [p.code, p]));

  it("finds the long rectangles of D1 and D3 at 152", () => {
    const sash = byCode.get("D1-S")!;
    expect(isRectangle(sash)).toBe(true);
    expect(boxW(sash.bounds)).toBeCloseTo(138.0, 1);
    expect(boxH(sash.bounds)).toBeCloseTo(33.3, 1);
    const g = plan(d.pieces, ...ISO_PAGES.A0).geometry;
    const tooBig = d.pieces.filter((p) => fitRotation(p, g) === null).map((p) => p.code);
    expect(tooBig).toEqual(["D1-S"]); // plan section 7.1: every D1 piece fits one A0 sheet except the sash
  });

  for (const [name, w, h] of SIZES) {
    describe(name, () => {
      const pl = plan(d.pieces, w, h);
      const g = pl.geometry;
      const printable: Box = [g.margin, g.margin, g.w - g.margin, g.h - g.margin];

      it("places every piece exactly once, unscaled", () => {
        const codes = [...pl.sheets.flatMap((s) => s.items.map((i) => i.code)), ...pl.tiles.map((t) => t.code)];
        expect(codes.sort()).toEqual(d.pieces.map((p) => p.code).sort());
      });

      it("keeps sheet pieces inside the content area without overlaps", () => {
        for (const s of pl.sheets) expect(sheetIssues(s, byCode, g)).toEqual([]);
      });

      it("keeps all page content inside the printable area", () => {
        const pages = buildPages({
          title: d.title,
          size: d.size,
          geometry: g,
          sheets: pl.sheets,
          tiles: pl.tiles,
          dims: pl.dims,
          byCode,
          shapesOf: (p) => pieceShapes(p, { lines: [p.code] }),
        });
        expect(pages.length).toBe(pl.pageCount);
        for (const pg of pages) {
          for (const it of pg.items) {
            const pts = it.shapes.flatMap((s) => (s.type === "path" ? s.pts : s.type === "circle" ? [s.c] : [s.at]));
            const mapped = pts.map(placeMap(it.place));
            if (it.clip)
              expect(inside([it.clip[0], it.clip[1]], printable) && inside([it.clip[2], it.clip[3]], printable)).toBe(
                true,
              );
            else for (const q of mapped) expect(inside(q, printable)).toBe(true);
          }
          for (const s of pg.decor) {
            const pts = s.type === "path" ? s.pts : s.type === "circle" ? [s.c] : [s.at];
            for (const q of pts) expect(inside(q, printable)).toBe(true);
          }
          if (pg.testSquare) {
            const [x, y] = pg.testSquare;
            expect(inside([x, y], g.content) && inside([x + 10, y + 10], g.content)).toBe(true);
          }
        }
      });

      it("rebuilds each tiled piece from its tiles within 0.1 mm", () => {
        for (const ts of pl.tiles) {
          const p = byCode.get(ts.code)!;
          const rotated = p.outline.map(placeMap({ tx: 0, ty: 0, rot: ts.rot, mirror: false }));
          // 1. every outline point is on at least one tile; joining tiles by their overlap guides puts it back in place
          for (const q of samples(rotated)) {
            let hits = 0;
            for (let r = 0; r < ts.rows; r++)
              for (let c = 0; c < ts.cols; c++) {
                const tb = tileBox(ts, c, r, g);
                if (!inside(q, tb)) continue;
                hits++;
                const tp = tilePlace(ts, c, r, g); // q is already rotated: only the translation is left
                const onPage: Pt = [q[0] + tp.tx, q[1] + tp.ty];
                expect(inside(onPage, g.content, 1e-6)).toBe(true);
                // assembled sheet: tile (c, r) is laid with its content corner at (c * stepX, r * stepY)
                const back: Pt = [
                  onPage[0] - g.content[0] + c * ts.stepX + ts.x0,
                  onPage[1] - g.content[1] + r * ts.stepY + ts.y0,
                ];
                expect(Math.hypot(back[0] - q[0], back[1] - q[1])).toBeLessThan(0.01);
              }
            expect(hits).toBeGreaterThan(0);
          }
          // 2. the core parts (each tile without its overlap strip) add up to the whole piece area
          let sum = 0;
          for (let r = 0; r < ts.rows; r++)
            for (let c = 0; c < ts.cols; c++) {
              const [x0, y0, x1, y1] = tileBox(ts, c, r, g);
              const core: Box = [
                x0,
                y0,
                c === ts.cols - 1 ? x1 : x1 - ts.overlap,
                r === ts.rows - 1 ? y1 : y1 - ts.overlap,
              ];
              sum += area(clipToBox(rotated, core));
            }
          expect(Math.abs(sum - area(rotated))).toBeLessThan(1e-6 * area(rotated) + 1e-6);
          // 3. the tiles cover the piece's bounds
          const [bx0, by0, bx1, by1] = bounds(rotated);
          const last = tileBox(ts, ts.cols - 1, ts.rows - 1, g);
          expect(last[2]).toBeGreaterThanOrEqual(bx1 - 1e-9);
          expect(last[3]).toBeGreaterThanOrEqual(by1 - 1e-9);
          expect(ts.x0).toBeCloseTo(bx0, 9);
          expect(ts.y0).toBeCloseTo(by0, 9);
        }
      });
    });
  }

  it("prints the measurement-not-confirmed warning on every page", () => {
    const pl = plan(d.pieces, ...ISO_PAGES.A4, ["D1-S"]);
    const warning = "Measurement not confirmed: Chest, Waist. Confirm or replace every value before you cut.";
    const pages = buildPages({
      title: d.title,
      size: d.size,
      geometry: pl.geometry,
      sheets: pl.sheets,
      tiles: pl.tiles,
      dims: pl.dims,
      byCode,
      shapesOf: (p) => pieceShapes(p, { lines: [p.code] }),
      warning,
    });
    expect(new Set(pages.map((p) => p.kind))).toEqual(new Set(["sheet", "map", "tile", "cutlist"]));
    for (const pg of pages) expect(pageSvg(pg)).toContain(warning);
    const pdf = Buffer.from(buildPdf(pages, d.title)).toString("latin1");
    expect(pdf.split("(Measurement not confirmed: Chest, Waist.").length - 1).toBe(pages.length);
  });

  it("offers the sash as cutting dimensions", () => {
    const pl = plan(d.pieces, ...ISO_PAGES.A0, ["D1-S"]);
    expect(pl.tiles).toEqual([]);
    expect(pl.dims.map((p) => p.code)).toEqual(["D1-S"]);
  });

  it("names tiles by column letter and row number", () => {
    expect([tileName(0, 0), tileName(1, 0), tileName(0, 1), tileName(25, 2), tileName(26, 0)]).toEqual([
      "A1",
      "B1",
      "A2",
      "Z3",
      "AA1",
    ]);
  });
});

const hasPoppler = (() => {
  try {
    execFileSync("pdftoppm", ["-v"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasPoppler)("PDF output (rendered with poppler)", () => {
  it("prints the 100 mm test square at 100 mm on A4 sheets and tiles", () => {
    const d = chartDraft("D1", "152");
    const byCode = new Map(d.pieces.map((p) => [p.code, p]));
    const pl = plan(d.pieces, ...ISO_PAGES.A4);
    const pages = buildPages({
      title: d.title,
      size: d.size,
      geometry: pl.geometry,
      sheets: pl.sheets,
      tiles: pl.tiles,
      dims: pl.dims,
      byCode,
      shapesOf: (p) => pieceShapes(p, { lines: [`${p.code} ${p.name}`, "Pampa i Łowicz"] }),
    });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pdf-"));
    const file = path.join(dir, "job.pdf");
    fs.writeFileSync(file, buildPdf(pages, `${d.title} Łowicz`));
    const info = execFileSync("pdfinfo", [file], { encoding: "utf8" });
    expect(info).toMatch(new RegExp(`Pages:\\s+${pages.length}\\b`));
    const size = /Page size:\s+([\d.]+) x ([\d.]+) pts/.exec(info)!;
    const [pw, ph] = [pl.geometry.w * PT_PER_CM, pl.geometry.h * PT_PER_CM];
    expect(Math.abs(+size[1] - pw)).toBeLessThan(0.01);
    expect(Math.abs(+size[2] - ph)).toBeLessThan(0.01);
    // render the first sheet and the first tile map at 254 dpi = 100 px per cm, and measure the square
    for (const idx of [0, pages.findIndex((p) => p.kind === "map")]) {
      const pg = pages[idx];
      expect(pg.testSquare).not.toBeNull();
      const out = path.join(dir, `p${idx}`);
      execFileSync("pdftoppm", [
        "-r",
        "254",
        "-gray",
        "-f",
        String(idx + 1),
        "-l",
        String(idx + 1),
        "-singlefile",
        file,
        out,
      ]);
      const pgm = fs.readFileSync(out + ".pgm");
      const header = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(pgm.subarray(0, 40).toString("latin1"))!;
      const W = +header[1];
      const data = pgm.subarray(header[0].length);
      const [sx, sy] = pg.testSquare!;
      const row = Math.round((sy + 2.5) * 100); // a row through the square, above its text
      const dark = (x: number) => data[row * W + x] < 128;
      const edge = (from: number) => {
        const xs: number[] = [];
        for (let x = from - 15; x <= from + 15; x++) if (dark(x)) xs.push(x);
        return xs.reduce((a, b) => a + b, 0) / xs.length;
      };
      const left = edge(Math.round(sx * 100));
      const right = edge(Math.round((sx + 10) * 100));
      expect(Math.abs(right - left - 1000)).toBeLessThanOrEqual(2); // 100 mm within 0.2 mm at 0.1 mm per pixel
    }
  });
});

describe("marks on a piece", () => {
  it("draw each buttonhole at its drafted length and each embroidered dot at its diameter", () => {
    const d = chartDraft("D4", "110");
    const front = d.pieces.find((p) => p.code === "D4-G-1")!;
    const dot = front.marks.find((m) => m.kind === "dot")!;
    const circles = pieceShapes(front, { lines: [front.code] }).filter((s) => s.type === "circle");
    expect(circles.some((s) => s.type === "circle" && Math.abs(s.r - dot.diameter! / 2) < 1e-9)).toBe(true);
    const band = d.pieces.find((p) => p.code === "D4-C")!;
    const hole = band.marks.find((m) => m.kind === "buttonhole")!;
    const lines = pieceShapes(band, { lines: [band.code] }).filter(
      (s) => s.type === "path" && s.pts.length === 2 && s.pts[0][1] === hole.y && s.pts[1][1] === hole.y,
    );
    const widths = lines.map((s) => (s.type === "path" ? Math.abs(s.pts[1][0] - s.pts[0][0]) : 0));
    expect(widths.some((w) => Math.abs(w - hole.length!) < 1e-9)).toBe(true);
    // a bar end at each end of the buttonhole, 0.3 cm long and vertical
    const bars = pieceShapes(band, { lines: [band.code] }).filter(
      (s) =>
        s.type === "path" &&
        s.pts.length === 2 &&
        s.pts[0][0] === s.pts[1][0] &&
        Math.abs(Math.abs(s.pts[0][0] - hole.x) - hole.length! / 2) < 1e-9 &&
        Math.abs(Math.abs(s.pts[1][1] - s.pts[0][1]) - 0.3) < 1e-9,
    );
    expect(bars.length).toBeGreaterThanOrEqual(2);
  });

  it("give a closed circle at the right radius for outputs that draw polylines (projector)", () => {
    const pts = circlePoints([3, 4], 0.55);
    expect(pts[0]).toEqual(pts[pts.length - 1].map((v) => Math.round(v * 1e9) / 1e9));
    for (const p of pts) expect(Math.hypot(p[0] - 3, p[1] - 4)).toBeCloseTo(0.55, 9);
  });
});
