// Print layout at 1:1 on any page size (plan section 7.1). Pieces are never scaled.
// A piece whose cutting outline fits the content area of one page goes on a sheet with other pieces;
// a piece that does not fit is tiled across pages of the same size with an overlap strip.
// All lengths in cm; page coordinates have the origin at the top-left corner of the page, y down.
import type { Piece, Pt } from "../../engine/types";
import { type Box, type Place, bounds, placeMap, placedBounds, polygonsOverlap } from "../../pattern/geometry";

/** Header and footer strips inside the printable area (title, page number; scale bar, legend). */
export const HEADER = 1.55;
export const FOOTER = 1.4;
/** Size of the test square and the space kept for it on a sheet. */
export const SQUARE = 10;

export interface PageGeometry {
  /** Page width and height after orientation. */
  w: number;
  h: number;
  margin: number;
  /** Area for pattern content: printable area minus header and footer. */
  content: Box;
}

export function pageGeometry(w: number, h: number, margin: number): PageGeometry {
  return { w, h, margin, content: [margin, margin + HEADER, w - margin, h - margin - FOOTER] };
}

export const boxW = (b: Box): number => b[2] - b[0];
export const boxH = (b: Box): number => b[3] - b[1];

/** True when the piece fits the content area at 0° or 90°; returns the rotation that fits, or null. */
export function fitRotation(p: Piece, g: PageGeometry): 0 | 90 | null {
  const W = boxW(g.content);
  const H = boxH(g.content);
  const [x0, y0, x1, y1] = p.bounds;
  const pw = x1 - x0;
  const ph = y1 - y0;
  if (pw <= W && ph <= H) return 0;
  if (ph <= W && pw <= H) return 90;
  return null;
}

/** A rectangle with four corners and axis-aligned sides (sash, waistband, strips). */
export function isRectangle(p: Piece): boolean {
  if (p.outline.length !== 4) return false;
  const [x0, y0, x1, y1] = bounds(p.outline);
  return p.outline.every(
    ([x, y]) =>
      (Math.abs(x - x0) < 1e-6 || Math.abs(x - x1) < 1e-6) && (Math.abs(y - y0) < 1e-6 || Math.abs(y - y1) < 1e-6),
  );
}

// ------------------------------------------------------------------ sheets (several pieces per page)

export interface SheetItem {
  code: string;
  place: Place;
}
export interface Sheet {
  items: SheetItem[];
}

/** Placement that puts the rotated piece's bounding box with its top-left corner at (x, y). */
export function placeAt(p: Piece, rot: number, x: number, y: number, mirror = false): Place {
  const [bx0, by0] = placedBounds(p.outline, rot, mirror);
  return { tx: x - bx0, ty: y - by0, rot, mirror };
}

/** Space kept for the test square in the top-right corner of every sheet's content area. */
export function squareBox(g: PageGeometry): Box {
  const [, y0, x1] = g.content;
  return [x1 - SQUARE, y0, x1, y0 + SQUARE];
}

/**
 * Proposed nesting: shelf packing of bounding boxes, largest first, on as few sheets as it can.
 * The test square takes the top-right corner of each sheet. The user can then move pieces.
 */
export function nestSheets(pieces: Piece[], g: PageGeometry, gap: number, reserveSquare = true): Sheet[] {
  const [cx0, cy0, cx1, cy1] = g.content;
  const sq = squareBox(g);
  const items = pieces
    .map((p) => {
      const rots = ([0, 90] as const).filter((r) => {
        const [bx0, by0, bx1, by1] = placedBounds(p.outline, r, false);
        return bx1 - bx0 <= cx1 - cx0 + 1e-9 && by1 - by0 <= cy1 - cy0 + 1e-9;
      });
      const sizes = rots.map((rot) => {
        const [bx0, by0, bx1, by1] = placedBounds(p.outline, rot, false);
        return { rot, w: bx1 - bx0, h: by1 - by0 };
      });
      return { p, sizes, area: sizes[0].w * sizes[0].h };
    })
    .sort((a, b) => b.area - a.area);
  const sheets: { sheet: Sheet; boxes: Box[] }[] = [];
  const free = (boxes: Box[], b: Box) =>
    b[0] >= cx0 - 1e-9 &&
    b[1] >= cy0 - 1e-9 &&
    b[2] <= cx1 + 1e-9 &&
    b[3] <= cy1 + 1e-9 &&
    !boxes.some(
      (o) =>
        b[0] < o[2] + gap - 1e-9 && o[0] < b[2] + gap - 1e-9 && b[1] < o[3] + gap - 1e-9 && o[1] < b[3] + gap - 1e-9,
    );
  /** Lowest, then leftmost free position on a sheet for any allowed rotation (bottom-left heuristic). */
  const findSpot = (boxes: Box[], it: (typeof items)[number]) => {
    const xs = [cx0, ...boxes.map((b) => b[2] + gap)];
    const ys = [cy0, ...boxes.map((b) => b[3] + gap)];
    let best: { x: number; y: number; rot: number; w: number; h: number } | null = null;
    for (const sz of it.sizes)
      for (const y of ys)
        for (const x of xs) {
          if (!free(boxes, [x, y, x + sz.w, y + sz.h])) continue;
          if (!best || y + sz.h < best.y + best.h - 1e-9 || (Math.abs(y + sz.h - best.y - best.h) < 1e-9 && x < best.x))
            best = { x, y, ...sz };
        }
    return best;
  };
  for (const it of items) {
    let placed = false;
    for (const s of sheets) {
      const spot = findSpot(s.boxes, it);
      if (!spot) continue;
      s.boxes.push([spot.x, spot.y, spot.x + spot.w, spot.y + spot.h]);
      s.sheet.items.push({ code: it.p.code, place: placeAt(it.p, spot.rot, spot.x, spot.y) });
      placed = true;
      break;
    }
    if (!placed) {
      // a new sheet keeps the test-square corner free when the piece leaves room for it
      const s = { sheet: { items: [] as SheetItem[] }, boxes: (reserveSquare ? [sq] : []) as Box[] };
      let spot = findSpot(s.boxes, it);
      if (!spot) {
        s.boxes = [];
        spot = findSpot(s.boxes, it)!;
      }
      s.boxes.push([spot.x, spot.y, spot.x + spot.w, spot.y + spot.h]);
      s.sheet.items.push({ code: it.p.code, place: placeAt(it.p, spot.rot, spot.x, spot.y) });
      sheets.push(s);
    }
  }
  return sheets.map((s) => s.sheet);
}

export interface SheetIssue {
  code: string;
  kind: "outside" | "overlap";
  other?: string;
}

/** Pieces that leave the content area or overlap another piece. */
export function sheetIssues(sheet: Sheet, byCode: Map<string, Piece>, g: PageGeometry): SheetIssue[] {
  const [cx0, cy0, cx1, cy1] = g.content;
  const polys = sheet.items.map((it) => ({
    code: it.code,
    poly: byCode.get(it.code)!.outline.map(placeMap(it.place)),
  }));
  const issues: SheetIssue[] = [];
  for (const { code, poly } of polys) {
    const [x0, y0, x1, y1] = bounds(poly);
    if (x0 < cx0 - 1e-6 || y0 < cy0 - 1e-6 || x1 > cx1 + 1e-6 || y1 > cy1 + 1e-6)
      issues.push({ code, kind: "outside" });
  }
  for (let i = 0; i < polys.length; i++)
    for (let j = i + 1; j < polys.length; j++)
      if (polygonsOverlap(polys[i].poly, polys[j].poly))
        issues.push({ code: polys[i].code, kind: "overlap", other: polys[j].code });
  return issues;
}

/** Where the test square goes on a sheet: the top-right corner if free, else the first free corner, else null. */
export function squarePosition(sheet: Sheet, byCode: Map<string, Piece>, g: PageGeometry): Pt | null {
  const [cx0, cy0, cx1, cy1] = g.content;
  const corners: Pt[] = [
    [cx1 - SQUARE, cy0],
    [cx1 - SQUARE, cy1 - SQUARE],
    [cx0, cy1 - SQUARE],
    [cx0, cy0],
  ];
  const polys = sheet.items.map((it) => byCode.get(it.code)!.outline.map(placeMap(it.place)));
  for (const [x, y] of corners) {
    const sq: Pt[] = [
      [x, y],
      [x + SQUARE, y],
      [x + SQUARE, y + SQUARE],
      [x, y + SQUARE],
    ];
    if (x >= cx0 - 1e-9 && y >= cy0 - 1e-9 && !polys.some((q) => polygonsOverlap(q, sq))) return [x, y];
  }
  return null;
}

// ------------------------------------------------------------------ tiles (one piece across several pages)

export interface TileSet {
  code: string;
  rot: number;
  cols: number;
  rows: number;
  /** Step between neighbouring tiles = content size - overlap. */
  stepX: number;
  stepY: number;
  overlap: number;
  /** Top-left corner of the rotated piece's bounding box (piece frame after rotation). */
  x0: number;
  y0: number;
}

export function tileCount(p: Piece, rot: number, g: PageGeometry, overlap: number): { cols: number; rows: number } {
  const [bx0, by0, bx1, by1] = placedBounds(p.outline, rot, false);
  const sx = boxW(g.content) - overlap;
  const sy = boxH(g.content) - overlap;
  return {
    cols: Math.max(1, Math.ceil((bx1 - bx0 - overlap) / sx - 1e-9)),
    rows: Math.max(1, Math.ceil((by1 - by0 - overlap) / sy - 1e-9)),
  };
}

/** Tile a piece; turns it 90° when that needs fewer pages. */
export function tilePiece(p: Piece, g: PageGeometry, overlap: number): TileSet {
  const a = tileCount(p, 0, g, overlap);
  const b = tileCount(p, 90, g, overlap);
  const rot = b.cols * b.rows < a.cols * a.rows ? 90 : 0;
  const { cols, rows } = rot ? b : a;
  const [x0, y0] = placedBounds(p.outline, rot, false);
  return {
    code: p.code,
    rot,
    cols,
    rows,
    stepX: boxW(g.content) - overlap,
    stepY: boxH(g.content) - overlap,
    overlap,
    x0,
    y0,
  };
}

/** Tile name: column letter and row number (A1, B1, A2). */
export function tileName(col: number, row: number): string {
  let s = "";
  let c = col;
  do {
    s = String.fromCharCode(65 + (c % 26)) + s;
    c = Math.floor(c / 26) - 1;
  } while (c >= 0);
  return `${s}${row + 1}`;
}

/** Box of tile (col, row) in the rotated piece frame. */
export function tileBox(t: TileSet, col: number, row: number, g: PageGeometry): Box {
  const x = t.x0 + col * t.stepX;
  const y = t.y0 + row * t.stepY;
  return [x, y, x + boxW(g.content), y + boxH(g.content)];
}

/** Placement of the piece on the page of tile (col, row): the tile box maps onto the content area. */
export function tilePlace(t: TileSet, col: number, row: number, g: PageGeometry): Place {
  const [bx, by] = tileBox(t, col, row, g);
  return { tx: g.content[0] - bx, ty: g.content[1] - by, rot: t.rot, mirror: false };
}

// ------------------------------------------------------------------ whole job

export interface PlanInput {
  pieces: Piece[];
  /** Page size in portrait, cm. */
  pageW: number;
  pageH: number;
  orientation: "auto" | "portrait" | "landscape";
  margin: number;
  overlap: number;
  gap: number;
  /** Codes of pieces given as cutting dimensions only. */
  dims: Set<string>;
}

export interface Plan {
  geometry: PageGeometry;
  orientation: "portrait" | "landscape";
  sheets: Sheet[];
  tiles: TileSet[];
  dims: Piece[];
  pageCount: number;
}

function planFor(inp: PlanInput, orientation: "portrait" | "landscape"): Plan {
  const [w, h] = orientation === "portrait" ? [inp.pageW, inp.pageH] : [inp.pageH, inp.pageW];
  const g = pageGeometry(w, h, inp.margin);
  const dims = inp.pieces.filter((p) => inp.dims.has(p.code));
  const paper = inp.pieces.filter((p) => !inp.dims.has(p.code));
  const fit = paper.filter((p) => fitRotation(p, g) !== null);
  const tiles = paper.filter((p) => fitRotation(p, g) === null).map((p) => tilePiece(p, g, inp.overlap));
  const sheets = nestSheets(fit, g, inp.gap);
  const pageCount = sheets.length + tiles.reduce((s, t) => s + t.cols * t.rows + 1, 0) + (dims.length ? 1 : 0);
  return { geometry: g, orientation, sheets, tiles, dims, pageCount };
}

/** Plan a print job; with orientation "auto" the app picks the orientation that needs fewer pages. */
export function planJob(inp: PlanInput): Plan {
  if (inp.orientation !== "auto") return planFor(inp, inp.orientation);
  const a = planFor(inp, "portrait");
  const b = planFor(inp, "landscape");
  return b.pageCount < a.pageCount ? b : a;
}
