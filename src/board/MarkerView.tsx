// Marker (plan section 9): the user outlines a part of an image with a polygon or a freehand lasso (stage A), or,
// with ML selection on, selects it with clicks (stage B, section 10.5), and gives it an element type and a note.
// A selected element is a region like a drawn one, with source "segmenter" and status proposed until confirmed.
// Points are stored as fractions of the image size.
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Circle, Group, Image as KImage, Layer, Line, Stage, Text } from "react-konva";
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
import { MlBar } from "./MlBar";
import { reasonText } from "./visionText";
import { ensureVision, initVision, useVision, visionSegmenter } from "../vision/ml";
import type { PromptPoint } from "../vision/types";

type Tool = "segment" | "polygon" | "freehand";

const HEIGHT = 640;
const CLOSE_PX = 10;

export function MarkerView({ item, onDone }: { item: BoardItem; onDone(): void }) {
  const { t } = useTranslation();
  const s = useProjects();
  const img = useBlobImage(item.image!.id);
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const v = useVision();
  const mlOn = v.loaded && v.enabled && v.support === "ok";
  // the tool the user picked; before that, click select when ML selection is on
  const [picked, setPicked] = useState<Tool | null>(null);
  const chosen = picked ?? (mlOn ? "segment" : "polygon");
  const tool: Tool = chosen === "segment" && !mlOn ? "polygon" : chosen;
  // click select: the points of the element being selected, and its region once the first mask is there
  const [pts, setPts] = useState<PromptPoint[]>([]);
  const [removing, setRemoving] = useState(false);
  const [live, setLive] = useState<string | null>(null);
  const [busy, setBusy] = useState<"encoding" | "selecting" | null>(null);
  const [segMsg, setSegMsg] = useState<string | null>(null);
  /** Number of the newest selection request; an answer to an older one is dropped. */
  const seq = useRef(0);
  const itemRef = useRef(item);
  const liveRef = useRef(live);
  /** Finish the element being selected: the next click starts a new one; an answer on its way is dropped. */
  const newElement = () => {
    seq.current++;
    liveRef.current = null;
    setBusy(null);
    setPts([]);
    setLive(null);
    setSegMsg(null);
  };
  /** Drop the element being selected, and its region. */
  const cancelElement = () => {
    if (liveRef.current) s.removeRegion(item.id, liveRef.current);
    newElement();
  };
  const undoPoint = () => {
    if (pts.length <= 1) cancelElement();
    else setPts((p) => p.slice(0, -1));
  };
  /** Another tool ends the element being selected. */
  const setTool = (x: Tool) => {
    newElement();
    setPicked(x);
  };
  const [draft, setDraft] = useState<Pt[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [lastType, setLastType] = useState<ElementType>("bodice");
  const typeRef = useRef(lastType);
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

  // the async selection below reads the newest item, element, element type, and colour sampler through refs, so
  // its effect runs only when the points, the tool, or the model phase change
  const sampleRef = useRef(sampleColour);
  useEffect(() => {
    itemRef.current = item;
    liveRef.current = live;
    typeRef.current = lastType;
    sampleRef.current = sampleColour;
  });

  // opening the marker tool on a photo is the first use: with ML selection on, it downloads the model (plan
  // section 10.5). Turning the switch on here also starts it (MlBar); a change from another tab waits for the next use.
  useEffect(() => {
    void initVision().then(() => ensureVision());
  }, []);

  // click select: each change of the points asks the model for the element's outline (the newest answer wins)
  useEffect(() => {
    if (tool !== "segment" || v.phase !== "ready" || !pts.some((p) => p.add)) return;
    const n = ++seq.current;
    const key = itemRef.current.image!.id;
    void (async () => {
      try {
        setBusy("encoding");
        const blob = await images.get(key);
        if (!blob) throw new Error("vision.notEncoded");
        await visionSegmenter.prepare(key, blob);
        if (n !== seq.current) return;
        setBusy("selecting");
        const r = await visionSegmenter.segment(key, pts);
        if (n !== seq.current) return;
        if (!r) return setSegMsg("marker.nothing");
        setSegMsg(null);
        const it = itemRef.current;
        const confidence = Math.round(r.score * 100) / 100;
        const cur = it.regions.find((x) => x.id === liveRef.current);
        const store = useProjects.getState();
        if (cur) {
          store.updateRegion(it.id, cur.id, { points: r.outline, confidence });
          if (cur.elementType === "colour") void sampleRef.current({ ...cur, points: r.outline });
        } else {
          const reg = newRegion(nextRegionNumber(it), "polygon", r.outline);
          reg.elementType = typeRef.current;
          reg.source = "segmenter";
          reg.status = "proposed";
          reg.confidence = confidence;
          store.addRegion(it.id, reg);
          liveRef.current = reg.id;
          setLive(reg.id);
          setSel(reg.id);
          if (reg.elementType === "colour") void sampleRef.current(reg);
        }
      } catch (e) {
        if (n === seq.current) setSegMsg(`failed:${(e as Error).message}`);
      } finally {
        if (n === seq.current) setBusy(null);
      }
    })();
  }, [pts, tool, v.phase]);

  // the key handler is replaced after each render, so it sees the current tool and points
  const onKey = useRef<(e: KeyboardEvent) => void>(() => undefined);
  useEffect(() => {
    onKey.current = (e: KeyboardEvent) => {
      // keys typed in a field, and Enter and Space on a button, belong to that control
      const el = e.target as HTMLElement;
      if (el?.closest?.("input, textarea, select, dialog")) return;
      if (el?.closest?.("button") && (e.key === "Enter" || e.key === " ")) return;
      if (tool === "segment") {
        if (e.key === "Enter" && pts.length) newElement();
        else if (e.key === "Escape" && pts.length) cancelElement();
        else if (e.key === "Backspace" && pts.length) undoPoint();
        return;
      }
      if (e.key === "Enter" && draft.length >= 3) closePolygon();
      else if (e.key === "Escape") setDraft([]);
      else if (e.key === "Backspace") setDraft((d) => d.slice(0, -1));
    };
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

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
          {mlOn && (
            <button
              className={tool === "segment" ? "tab on" : "tab"}
              aria-pressed={tool === "segment"}
              onClick={() => setTool("segment")}
              data-testid="marker-tool-segment"
            >
              {t("marker.segment")}
            </button>
          )}
          <button
            className={tool === "polygon" ? "tab on" : "tab"}
            aria-pressed={tool === "polygon"}
            onClick={() => setTool("polygon")}
            data-testid="marker-tool-polygon"
          >
            {t("marker.polygon")}
          </button>
          <button
            className={tool === "freehand" ? "tab on" : "tab"}
            aria-pressed={tool === "freehand"}
            onClick={() => setTool("freehand")}
            data-testid="marker-tool-freehand"
          >
            {t("marker.freehand")}
          </button>
          {tool === "segment" ? (
            <>
              <button
                className={removing ? "tab" : "tab on"}
                aria-pressed={!removing}
                onClick={() => setRemoving(false)}
                data-testid="marker-add-area"
              >
                {t("marker.addArea")}
              </button>
              <button
                className={removing ? "tab on" : "tab"}
                aria-pressed={removing}
                onClick={() => setRemoving(true)}
                data-testid="marker-remove-area"
              >
                {t("marker.removeArea")}
              </button>
              <button disabled={!pts.length} onClick={newElement} data-testid="marker-new-element">
                {t("marker.newElement")}
              </button>
              <button disabled={!pts.length} onClick={undoPoint} data-testid="marker-undo-point">
                {t("marker.undoPoint")}
              </button>
              <button disabled={!pts.length} onClick={cancelElement} data-testid="marker-cancel-element">
                {t("marker.cancelElement")}
              </button>
            </>
          ) : (
            <>
              <button disabled={draft.length < 3} onClick={closePolygon} data-testid="marker-close">
                {t("marker.close")}
              </button>
              <button disabled={!draft.length} onClick={() => setDraft((d) => d.slice(0, -1))}>
                {t("marker.undo")}
              </button>
              <button disabled={!draft.length} onClick={() => setDraft([])}>
                {t("marker.cancel")}
              </button>
            </>
          )}
          <button onClick={onDone} data-testid="marker-done">
            {t("marker.done")}
          </button>
        </div>
        <MlBar />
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
              if (p && tool === "segment") {
                // a click after an error or a change in another tab starts the download again
                if (v.phase === "idle" || v.phase === "error") void ensureVision();
                const shift = (e.evt as MouseEvent).shiftKey;
                setPts((q) => [...q, { at: toFrac(...p), add: removing === shift }]);
                return;
              }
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
              {tool === "segment" &&
                pts.map((q, i) => {
                  const [x, y] = toPx(q.at);
                  return (
                    <Group key={i} listening={false}>
                      <Circle
                        x={x}
                        y={y}
                        radius={7}
                        fill={q.add ? "#1c6b31" : "#a51d2d"}
                        stroke="#fff"
                        strokeWidth={2}
                      />
                      <Line
                        points={q.add ? [x - 4, y, x + 4, y, x, y, x, y - 4, x, y + 4] : [x - 4, y, x + 4, y]}
                        stroke="#fff"
                        strokeWidth={2}
                      />
                    </Group>
                  );
                })}
              {tool === "freehand" && draft.length > 1 && (
                <Line points={freehandOutline(draft)} closed fill="#d42a36" listening={false} />
              )}
            </Layer>
          </Stage>
        </div>
        <p className="hint">
          {t(
            tool === "segment"
              ? "marker.hintSegment"
              : tool === "polygon"
                ? "marker.hintPolygon"
                : "marker.hintFreehand",
          )}
        </p>
        {tool === "segment" && (
          <p role="status" aria-live="polite" className="hint" data-testid="segment-status">
            {busy
              ? t(busy === "encoding" ? "marker.encoding" : "marker.selecting")
              : pts.length && v.phase !== "ready"
                ? t("marker.waiting")
                : segMsg?.startsWith("failed:")
                  ? t("marker.segmentFailed", { reason: reasonText(t, segMsg.slice(7)) })
                  : segMsg
                    ? t(segMsg)
                    : null}
          </p>
        )}
      </div>
      <aside className="board-side">
        <label className="stack">
          {t("marker.photoNote")}
          <input
            value={item.note}
            onChange={(e) => s.updateItem(item.id, { note: e.target.value })}
            data-testid="marker-photo-note"
          />
        </label>
        <p className="hint">{t("marker.photoNoteHint")}</p>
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
              {r.source === "segmenter" && (
                <p className="hint" data-testid={`region-source-${r.n}`}>
                  {t("marker.fromMl", { score: (r.confidence ?? 0).toFixed(2) })}
                </p>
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
