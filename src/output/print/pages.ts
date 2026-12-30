// Pages of one print job: sheets, then each tiled set (a map page and its tiles), then the cutting list.
// Every page carries the page number, the design title and size, the legend, a 10 cm scale bar, and the
// labels of the pieces on it. Sheets and each tiled set carry a 10 cm test square.
import { tx } from "../../i18n";
import type { Piece, Pt } from "../../engine/types";
import type { Box, Place } from "../../pattern/geometry";
import { placeMap } from "../../pattern/geometry";
import type { Shape } from "../../pattern/drawing";
import {
  type PageGeometry,
  type Sheet,
  type TileSet,
  SQUARE,
  boxH,
  boxW,
  squarePosition,
  tileBox,
  tileName,
  tilePlace,
} from "./layout";

export interface PageItem {
  shapes: Shape[];
  place: Place;
  /** Clip box in page coordinates (tiles). */
  clip?: Box;
}

export interface PageModel {
  kind: "sheet" | "map" | "tile" | "cutlist";
  geometry: PageGeometry;
  /** Header lines: title line, then the page line. */
  header: string[];
  /** Piece labels listed in the header. */
  pieces: string[];
  items: PageItem[];
  /** Page decoration in page coordinates: overlap guides, match marks, tile map, texts. */
  decor: Shape[];
  testSquare: Pt | null;
  scaleBar: Pt;
  /** Legend entries drawn in the footer. */
  legend: boolean;
  /** Warning printed on the page, such as "measurement not confirmed". */
  warning?: string;
}

export interface JobInput {
  title: string;
  size: string;
  geometry: PageGeometry;
  sheets: Sheet[];
  tiles: TileSet[];
  /** Pieces given as cutting dimensions only. */
  dims: Piece[];
  byCode: Map<string, Piece>;
  shapesOf: (p: Piece) => Shape[];
  /** Printed on every page when set (plan section 5.5: "measurement not confirmed"). */
  warning?: string;
}

const t = tx;

function pieceTitle(p: Piece): string {
  return `${p.code} ${p.name} · ${p.cut}`;
}

export function buildPages(job: JobInput): PageModel[] {
  const g = job.geometry;
  const pages: (Omit<PageModel, "header"> & { name: string })[] = [];
  const scaleBar: Pt = [g.margin, g.h - g.margin - 0.5];

  job.sheets.forEach((s, i) => {
    pages.push({
      name: t("print.sheetName", { n: i + 1 }),
      kind: "sheet",
      geometry: g,
      pieces: s.items.map((it) => pieceTitle(job.byCode.get(it.code)!)),
      items: s.items.map((it) => ({ shapes: job.shapesOf(job.byCode.get(it.code)!), place: it.place })),
      decor: [],
      testSquare: squarePosition(s, job.byCode, g),
      scaleBar,
      legend: true,
    });
  });

  for (const ts of job.tiles) {
    const p = job.byCode.get(ts.code)!;
    pages.push({
      name: t("print.mapName", { code: p.code }),
      kind: "map",
      geometry: g,
      pieces: [pieceTitle(p)],
      items: [],
      decor: tileMap(p, ts, g),
      testSquare: [g.content[2] - SQUARE, g.content[3] - SQUARE],
      scaleBar,
      legend: false,
    });
    for (let row = 0; row < ts.rows; row++)
      for (let col = 0; col < ts.cols; col++) {
        pages.push({
          name: t("print.tileName", { code: p.code, tile: tileName(col, row), cols: ts.cols, rows: ts.rows }),
          kind: "tile",
          geometry: g,
          pieces: [pieceTitle(p)],
          items: [{ shapes: job.shapesOf(p), place: tilePlace(ts, col, row, g), clip: g.content }],
          decor: tileDecor(ts, col, row, g),
          testSquare: null,
          scaleBar,
          legend: true,
        });
      }
  }

  if (job.dims.length) {
    const lines: Shape[] = [];
    let y = g.content[1] + 1;
    lines.push({ type: "text", at: [g.w / 2, y], size: 0.5, text: t("print.cutListTitle"), bold: true });
    for (const p of job.dims) {
      y += 0.9;
      const [x0, y0, x1, y1] = p.bounds;
      lines.push({
        type: "text",
        at: [g.w / 2, y],
        size: 0.4,
        text: t("print.cutListRow", {
          code: p.code,
          name: p.name,
          w: (x1 - x0).toFixed(1),
          h: (y1 - y0).toFixed(1),
          cut: p.cut,
          fabric: p.fabric,
        }),
      });
    }
    y += 1.2;
    lines.push({ type: "text", at: [g.w / 2, y], size: 0.35, text: t("print.cutListNote") });
    pages.push({
      name: t("print.cutListName"),
      kind: "cutlist",
      geometry: g,
      pieces: job.dims.map(pieceTitle),
      items: [],
      decor: lines,
      testSquare: null,
      scaleBar,
      legend: false,
    });
  }

  const total = pages.length;
  const firstSquare = pages.findIndex((p) => p.testSquare);
  return pages.map(({ name, ...pg }, i) => ({
    ...pg,
    decor:
      pg.kind === "sheet" && !pg.testSquare && firstSquare >= 0
        ? [
            ...pg.decor,
            {
              type: "text",
              at: [g.w - g.margin, g.margin + 0.4],
              size: 0.3,
              text: t("print.squareElsewhere", { page: firstSquare + 1 }),
              anchor: "end",
            } as Shape,
          ]
        : pg.decor,
    warning: job.warning,
    header: [
      t("print.headerTitle", { title: job.title, size: job.size }),
      t("print.headerPage", { page: i + 1, total, name }),
    ],
  }));
}

/** Dashed overlap guides and match marks on a tile. The next tile's content edge goes on the guide. */
function tileDecor(ts: TileSet, col: number, row: number, g: PageGeometry): Shape[] {
  const [cx0, cy0, cx1, cy1] = g.content;
  const out: Shape[] = [
    {
      type: "path",
      kind: "sew",
      pts: [
        [cx0, cy0],
        [cx1, cy0],
        [cx1, cy1],
        [cx0, cy1],
      ],
      closed: true,
    },
  ];
  // Match marks every 10 cm: diamonds on the guides, half diamonds (pointing in) on the left and top content edges.
  // When a tile's content edge lies on its neighbour's guide, each half diamond meets a diamond.
  const marks = (a: Pt, b: Pt, vertical: boolean, half = false) => {
    const len = vertical ? b[1] - a[1] : b[0] - a[0];
    for (let d = 5; d < len; d += 10) {
      const [x, y]: Pt = vertical ? [a[0], a[1] + d] : [a[0] + d, a[1]];
      const k = 0.3;
      const pts: Pt[] = vertical
        ? half
          ? [
              [x, y - k],
              [x + k, y],
              [x, y + k],
            ]
          : [
              [x - k, y],
              [x, y - k],
              [x + k, y],
              [x, y + k],
            ]
        : half
          ? [
              [x - k, y],
              [x, y + k],
              [x + k, y],
            ]
          : [
              [x - k, y],
              [x, y - k],
              [x + k, y],
              [x, y + k],
            ];
      out.push({ type: "path", kind: "grain", pts, closed: true });
    }
  };
  if (col < ts.cols - 1) {
    const x = cx1 - ts.overlap;
    out.push({
      type: "path",
      kind: "fold",
      pts: [
        [x, cy0],
        [x, cy1],
      ],
    });
    marks([x, cy0], [x, cy1], true);
    out.push({ type: "text", at: [cx1 - ts.overlap / 2, cy0 + 1.5], size: 0.35, text: tileName(col + 1, row) });
  }
  if (row < ts.rows - 1) {
    const y = cy1 - ts.overlap;
    out.push({
      type: "path",
      kind: "fold",
      pts: [
        [cx0, y],
        [cx1, y],
      ],
    });
    marks([cx0, y], [cx1, y], false);
    out.push({ type: "text", at: [cx0 + 2, cy1 - ts.overlap / 2 + 0.15], size: 0.35, text: tileName(col, row + 1) });
  }
  if (col > 0) marks([cx0, cy0], [cx0, cy1], true, true);
  if (row > 0) marks([cx0, cy0], [cx1, cy0], false, true);
  out.push({
    type: "text",
    at: [(cx0 + cx1) / 2, cy0 + 0.6],
    size: 0.5,
    text: tileName(col, row),
    bold: true,
    color: "#666666",
  });
  return out;
}

/** Tile map: the piece outline and the tile grid, scaled to fit beside the test square. */
function tileMap(p: Piece, ts: TileSet, g: PageGeometry): Shape[] {
  const [cx0, cy0, cx1, cy1] = g.content;
  const fullW = ts.cols * ts.stepX + ts.overlap;
  const fullH = ts.rows * ts.stepY + ts.overlap;
  const help = t("print.mapHelp").split("\n");
  const area: Box = [cx0, cy0 + 1.5, cx1 - SQUARE - 1, cy1 - 0.6 * help.length - 0.6];
  const k = Math.min(boxW(area) / fullW, boxH(area) / fullH);
  const ox = area[0] + (boxW(area) - fullW * k) / 2;
  const oy = area[1];
  const map = (q: Pt): Pt => [ox + (q[0] - ts.x0) * k, oy + (q[1] - ts.y0) * k];
  const out: Shape[] = [
    {
      type: "text",
      at: [cx0, cy0 + 0.8],
      size: 0.5,
      text: t("print.mapTitle", { code: p.code, n: ts.cols * ts.rows }),
      bold: true,
      anchor: "start",
    },
  ];
  const outline = p.outline.map(placeMap({ tx: 0, ty: 0, rot: ts.rot, mirror: false })).map(map);
  out.push({ type: "path", kind: "cut", pts: outline, closed: true });
  for (let row = 0; row < ts.rows; row++)
    for (let col = 0; col < ts.cols; col++) {
      const [x0, y0, x1, y1] = tileBox(ts, col, row, g);
      const a = map([x0, y0]);
      const b = map([x1, y1]);
      out.push({ type: "path", kind: "place", pts: [a, [b[0], a[1]], b, [a[0], b[1]]], closed: true });
      out.push({
        type: "text",
        at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
        size: Math.min(1, Math.max(0.3, (b[0] - a[0]) / 4)),
        text: tileName(col, row),
        bold: true,
      });
    }
  help.forEach((line, i) =>
    out.push({ type: "text", at: [cx0, cy1 - 0.6 * (help.length - i) + 0.3], size: 0.3, text: line, anchor: "start" }),
  );
  return out;
}

export const pageBox = (pg: PageModel): Box => [
  pg.geometry.margin,
  pg.geometry.margin,
  pg.geometry.w - pg.geometry.margin,
  pg.geometry.h - pg.geometry.margin,
];
export const contentHeight = (g: PageGeometry): number => boxH(g.content);
