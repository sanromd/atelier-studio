// Manual marker (plan section 9, stage A): the user outlines a part of an image with a polygon or a freehand
// lasso, and gives it an element type and a note. Points are stored as fractions of the image size.
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Group, Image as KImage, Layer, Line, Stage, Text } from "react-konva";
import type Konva from "konva";
import { getStroke } from "perfect-freehand";
import type { Pt } from "../engine/types";
import { useProjects } from "../model/projects";
import { images } from "../model/images";
import {
  ELEMENT_TYPES,
  newId,
  newRegion,
  nextRegionNumber,
  type BoardItem,
  type ElementType,
  type Region,
} from "../model/project";
import { centroid } from "../pattern/geometry";
import { useBlobImage } from "./useBlobImage";
import { loadPixels, meanHex, pixelList, polyArea, simplify, simplifyClosed, type Pixels } from "./pixels";

const HEIGHT = 640;
const CLOSE_PX = 10;

export function MarkerView({ item, onDone }: { item: BoardItem; onDone(): void }) {
  const { t } = useTranslation();
  const s = useProjects();
  const img = useBlobImage(item.image!.id);
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [tool, setTool] = useState<"polygon" | "freehand">("polygon");
  const [draft, setDraft] = useState<Pt[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [lastType, setLastType] = useState<ElementType>("bodice");
  const pixels = useRef<Pixels | null>(null);
  /** Freehand points as they come in (state updates can lag behind fast pointer moves). */
  const free = useRef<Pt[]>([]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // image placement: fit inside the stage with a 20 px margin
  const iw = item.image!.width;
  const ih = item.image!.height;
  const k = Math.min((width - 40) / iw, (HEIGHT - 40) / ih);
  const ox = (width - iw * k) / 2;
  const oy = (HEIGHT - ih * k) / 2;
  const toPx = ([x, y]: Pt): Pt => [ox + x * iw * k, oy + y * ih * k];
  const toFrac = (px: number, py: number): Pt => [
    Math.min(1, Math.max(0, (px - ox) / (iw * k))),
    Math.min(1, Math.max(0, (py - oy) / (ih * k))),
  ];

  const sampleColour = useCallback(
    async (r: Region) => {
      if (!pixels.current) {
        const blob = await images.get(item.image!.id);
        if (!blob) return;
        pixels.current = await loadPixels(blob);
      }
      s.updateRegion(item.id, r.id, { colour: meanHex(pixelList(pixels.current, r.points)) });
    },
    [item.id, item.image, s],
  );

  const finish = useCallback(
    (pts: Pt[], shape: Region["shape"], stroke: Pt[] = []) => {
      // drop repeated points (a double-click adds the last point twice)
      const clean = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-4);
      if (clean.length < 3 || polyArea(clean) < 1e-5) return;
      const r = newRegion(nextRegionNumber(item), shape, clean, stroke);
      r.elementType = lastType;
      s.addRegion(item.id, r);
      setSel(r.id);
      if (r.elementType === "colour") void sampleColour(r);
    },
    [item, lastType, s, sampleColour],
  );

  const closePolygon = useCallback(() => {
    finish(draft, "polygon");
    setDraft([]);
  }, [draft, finish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.("input, textarea, select");
      if (typing) return;
      if (e.key === "Enter" && draft.length >= 3) closePolygon();
      else if (e.key === "Escape") setDraft([]);
      else if (e.key === "Backspace") setDraft((d) => d.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [draft, closePolygon]);

  const pointer = (e: Konva.KonvaEventObject<Event>): [number, number] | null => {
    const p = e.target.getStage()?.getPointerPosition();
    return p ? [p.x, p.y] : null;
  };

  const freehandOutline = (pts: Pt[]): number[] =>
    getStroke(pts.map(toPx), { size: 4, thinning: 0.3, smoothing: 0.6, streamline: 0.4 }).flat();

  return (
    <div className="board-layout" data-testid="marker">
      <div className="board-main">
        <div className="row toolbar">
          <strong>{t("marker.title", { name: item.image!.name })}</strong>
          <button
            className={tool === "polygon" ? "tab on" : "tab"}
            onClick={() => setTool("polygon")}
            data-testid="marker-tool-polygon"
          >
            {t("marker.polygon")}
          </button>
          <button
            className={tool === "freehand" ? "tab on" : "tab"}
            onClick={() => setTool("freehand")}
            data-testid="marker-tool-freehand"
          >
            {t("marker.freehand")}
          </button>
          <button disabled={draft.length < 3} onClick={closePolygon} data-testid="marker-close">
            {t("marker.close")}
          </button>
          <button disabled={!draft.length} onClick={() => setDraft((d) => d.slice(0, -1))}>
            {t("marker.undo")}
          </button>
          <button disabled={!draft.length} onClick={() => setDraft([])}>
            {t("marker.cancel")}
          </button>
          <button onClick={onDone} data-testid="marker-done">
            {t("marker.done")}
          </button>
        </div>
        <div ref={wrap} className="stagewrap marker-stage" data-testid="marker-stage">
          <Stage
            width={width}
            height={HEIGHT}
            onMouseDown={(e) => {
              const p = pointer(e);
              if (!p || tool !== "freehand") return;
              setDrawing(true);
              free.current = [toFrac(...p)];
              setDraft(free.current);
            }}
            onMouseMove={(e) => {
              const p = pointer(e);
              if (!p || tool !== "freehand" || !drawing) return;
              free.current = [...free.current, toFrac(...p)];
              setDraft(free.current);
            }}
            onMouseUp={() => {
              if (tool !== "freehand" || !drawing) return;
              setDrawing(false);
              const pts = free.current;
              free.current = [];
              setDraft([]);
              if (pts.length >= 3) finish(simplifyClosed(pts, 0.002), "freehand", simplify(pts, 0.0005));
            }}
            onClick={(e) => {
              const p = pointer(e);
              if (!p || tool !== "polygon") return;
              if (draft.length >= 3) {
                const [fx, fy] = toPx(draft[0]);
                if (Math.hypot(fx - p[0], fy - p[1]) < CLOSE_PX) return closePolygon();
              }
              setDraft((d) => [...d, toFrac(...p)]);
            }}
            onDblClick={() => tool === "polygon" && draft.length >= 3 && closePolygon()}
          >
            <Layer>
              {img && <KImage image={img} x={ox} y={oy} width={iw * k} height={ih * k} listening={false} />}
              {item.regions.map((r) => {
                const [cx, cy] = toPx(centroid(r.points));
                const on = r.id === sel;
                return (
                  <Group key={r.id} listening={false}>
                    <Line
                      points={r.points.flatMap((p) => toPx(p))}
                      closed
                      fill={on ? "rgba(255,207,51,0.35)" : "rgba(255,207,51,0.18)"}
                      stroke={on ? "#c47f00" : "#ffcf33"}
                      strokeWidth={on ? 3 : 2}
                    />
                    <Text x={cx - 8} y={cy - 8} text={String(r.n)} fontSize={16} fontStyle="bold" fill="#1d1d1d" />
                  </Group>
                );
              })}
              {tool === "polygon" && draft.length > 0 && (
                <Line
                  points={draft.flatMap((p) => toPx(p))}
                  stroke="#d42a36"
                  strokeWidth={2}
                  dash={[6, 4]}
                  listening={false}
                />
              )}
              {tool === "polygon" &&
                draft.map((p, i) => {
                  const [x, y] = toPx(p);
                  return (
                    <Line
                      key={i}
                      points={[x - 3, y, x + 3, y, x, y, x, y - 3, x, y + 3]}
                      stroke="#d42a36"
                      strokeWidth={2}
                      listening={false}
                    />
                  );
                })}
              {tool === "freehand" && draft.length > 1 && (
                <Line points={freehandOutline(draft)} closed fill="#d42a36" listening={false} />
              )}
            </Layer>
          </Stage>
        </div>
        <p className="hint">{t(tool === "polygon" ? "marker.hintPolygon" : "marker.hintFreehand")}</p>
      </div>
      <aside className="board-side">
        <h3>{t("marker.regions")}</h3>
        {!item.regions.length && <p className="hint">{t("marker.none")}</p>}
        <ol className="regions" data-testid="region-list">
          {item.regions.map((r) => (
            <li key={r.id} className={r.id === sel ? "region on" : "region"} onClick={() => setSel(r.id)}>
              <div className="row">
                <strong>{t("marker.region", { n: r.n })}</strong>
                <select
                  value={r.elementType}
                  data-testid={`region-type-${r.n}`}
                  onChange={(e) => {
                    const et = e.target.value as ElementType;
                    setLastType(et);
                    s.updateRegion(item.id, r.id, { elementType: et });
                    if (et === "colour" && !r.colour) void sampleColour(r);
                  }}
                >
                  {ELEMENT_TYPES.map((et) => (
                    <option key={et} value={et}>
                      {t(`element.${et}`)}
                    </option>
                  ))}
                </select>
                <button onClick={() => s.removeRegion(item.id, r.id)} data-testid={`region-delete-${r.n}`}>
                  {t("marker.delete")}
                </button>
              </div>
              <label className="stack">
                {t("marker.note")}
                <input
                  value={r.note}
                  onChange={(e) => s.updateRegion(item.id, r.id, { note: e.target.value })}
                  data-testid={`region-note-${r.n}`}
                />
              </label>
              {r.elementType === "motif" && (
                <label className="stack">
                  {t("marker.widthMm")}
                  <input
                    type="number"
                    min={5}
                    max={600}
                    step={1}
                    value={r.widthMm ?? ""}
                    onChange={(e) =>
                      s.updateRegion(item.id, r.id, { widthMm: e.target.value ? Number(e.target.value) : null })
                    }
                    data-testid={`region-width-${r.n}`}
                  />
                  {!r.widthMm && <span className="hint">{t("marker.motifNeedsWidth")}</span>}
                </label>
              )}
              {r.elementType === "colour" && (
                <div className="row">
                  {t("marker.colour")} <span className="chip" style={{ background: r.colour ?? "transparent" }} />{" "}
                  <code data-testid={`region-colour-${r.n}`}>{r.colour ?? "…"}</code>
                  <button onClick={() => void sampleColour(r)}>{t("marker.resample")}</button>
                  <button
                    disabled={!r.colour}
                    onClick={() =>
                      r.colour &&
                      s.addSwatches([
                        {
                          id: newId(),
                          name: r.note || t("marker.region", { n: r.n }),
                          hex: r.colour,
                          role: "",
                          source: "region",
                          status: "proposed",
                        },
                      ])
                    }
                  >
                    {t("marker.toPalette")}
                  </button>
                </div>
              )}
              {r.status === "proposed" && (
                <p className="hint">
                  {t("marker.proposed")}{" "}
                  <button onClick={() => s.updateRegion(item.id, r.id, { status: "confirmed" })}>
                    {t("marker.confirm")}
                  </button>
                </p>
              )}
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
