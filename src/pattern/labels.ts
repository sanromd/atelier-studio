import { tx } from "../i18n";
import type { Piece } from "../engine/types";
import { type LabelText, pieceShapes, type Shape } from "./drawing";

/** The label block printed on a piece: code and name, size, cut, fabric, seam allowances, note. */
export function pieceLabel(p: Piece, size: string): LabelText {
  return {
    lines: [
      `${p.code}  ${p.name}`,
      tx("pattern.sizeLine", { size }),
      p.cut,
      tx("pattern.fabricLine", { fabric: p.fabric }),
      p.sa,
      ...(p.note ? [p.note] : []),
    ],
  };
}

export const shapesFor = (p: Piece, size: string, opts?: { sewing?: boolean; placement?: boolean }): Shape[] =>
  pieceShapes(p, pieceLabel(p, size), opts);
