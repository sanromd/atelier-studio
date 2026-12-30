import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DraftState } from "../../app/draft";
import { useStudio } from "../../app/store";
import { notConfirmedText } from "../../app/flags";
import type { Piece, Pt } from "../../engine/types";
import { parseCut } from "../../pattern/cut";
import {
  type Box,
  type Place,
  bounds,
  centroid,
  placeMap,
  placedBounds,
  polygonsOverlap,
} from "../../pattern/geometry";
import { pieceShapes, type Shape } from "../../pattern/drawing";
import { pieceLabel } from "../../pattern/labels";
import { apply, homography, invert, localScale, type H3 } from "./homography";
import { openFold, pieceSets, fitsArea, sections, sectionShift, sectionName } from "./pieces";
import {
  type CutSession,
  type GridResult,
  type GridSpot,
  GRID_SPOTS,
  GRID_TOLERANCE_MM,
  clampUsable,
  gridPasses,
  gridSpots,
} from "./settings";

type Mode = "calibrate" | "grid" | "cut";

const screenKey = () => `${window.innerWidth}x${window.innerHeight}`;

function defaultCorners(W: number, H: number): Pt[] {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const s = Math.min((w * 0.8) / W, (h * 0.8) / H);
  const ox = (w - W * s) / 2;
  const oy = (h - H * s) / 2;
  return [
    [ox, oy],
    [ox + W * s, oy],
    [ox + W * s, oy + H * s],
    [ox, oy + H * s],
  ];
}

export function ProjectorView({ ds }: { ds: DraftState }) {
  const { t } = useTranslation();
  const pj = useStudio((s) => s.projector);
  const setProjector = useStudio((s) => s.setProjector);
  const [open, setOpen] = useState<Mode | null>(null);
  const d = ds.draft;
  if (!d) return null;
  const key = `${d.design}:${d.size}:${ds.unconfirmed.length ? "draft" : "ok"}`;
  const session: CutSession =
    pj.session && pj.session.key === key
      ? pj.session
      : {
          key,
          selected: d.pieces.map((p) => p.code),
          positions: {},
          cut: {},
          opened: [],
          set: 0,
          single: null,
          section: 0,
        };
  const setSession = (p: Partial<CutSession>) => setProjector({ session: { ...session, ...p } });
  const u = pj.usable;
  const gridOk = pj.grid && pj.grid.usable === JSON.stringify(u) && gridPasses(pj.grid.results);

  return (
    <div className="projector-setup">
      <section className="panel">
        <h2>{t("proj.title")}</h2>
        <p className="hint">{t("proj.intro")}</p>
        <h3>{t("proj.areaTitle")}</h3>
        <p className="hint">{t("proj.areaHelp")}</p>
        <div className="row">
          <label>
            {t("proj.areaW")}{" "}
            <input
              type="number"
              className="short"
              step="0.1"
              min="10"
              value={pj.areaW}
              data-testid="area-w"
              onChange={(e) =>
                setProjector({
                  areaW: +e.target.value,
                  usable: clampUsable({ ...u, w: Math.max(u.w, +e.target.value) }, +e.target.value, pj.areaH),
                  grid: null,
                })
              }
            />
          </label>
          <label>
            {t("proj.areaH")}{" "}
            <input
              type="number"
              className="short"
              step="0.1"
              min="10"
              value={pj.areaH}
              data-testid="area-h"
              onChange={(e) =>
                setProjector({
                  areaH: +e.target.value,
                  usable: clampUsable({ ...u, h: Math.max(u.h, +e.target.value) }, pj.areaW, +e.target.value),
                  grid: null,
                })
              }
            />
          </label>
          <button onClick={() => setOpen("calibrate")} data-testid="calibrate">
            {t("proj.calibrate")}
          </button>
          <span className="hint">
            {pj.corners ? t("proj.calibrated", { screen: pj.screen }) : t("proj.notCalibrated")}
          </span>
        </div>
        <h3>{t("proj.usableTitle")}</h3>
        <p className="hint">{t("proj.usableHelp")}</p>
        <div className="row">
          {(["x", "y", "w", "h"] as const).map((k) => (
            <label key={k}>
              {t(`proj.usable.${k}`)}{" "}
              <input
                type="number"
                className="short"
                step="0.5"
                value={u[k]}
                data-testid={`usable-${k}`}
                onChange={(e) =>
                  setProjector({ usable: clampUsable({ ...u, [k]: +e.target.value }, pj.areaW, pj.areaH) })
                }
              />
            </label>
          ))}
          <button onClick={() => setProjector({ usable: { x: 0, y: 0, w: pj.areaW, h: pj.areaH } })}>
            {t("proj.fullArea")}
          </button>
        </div>
        <h3>{t("proj.gridTitle")}</h3>
        <p className="hint">{t("proj.gridHelp", { tol: GRID_TOLERANCE_MM })}</p>
        <div className="row">
          <button onClick={() => setOpen("grid")} disabled={!pj.corners} data-testid="grid-test">
            {t("proj.gridStart")}
          </button>
          <span className={gridOk ? "ok" : "warn"} data-testid="grid-status">
            {pj.grid && pj.grid.usable === JSON.stringify(u)
              ? t(gridPasses(pj.grid.results) ? "proj.gridPass" : "proj.gridFail", { date: pj.grid.date })
              : t("proj.gridNone")}
          </span>
        </div>
      </section>
      <section className="panel">
        <h3>{t("proj.piecesTitle")}</h3>
        <div className="row">
          <button onClick={() => setSession({ selected: d.pieces.map((p) => p.code), positions: {}, set: 0 })}>
            {t("print.all")}
          </button>
          <button onClick={() => setSession({ selected: [], positions: {}, set: 0 })}>{t("print.none")}</button>
          <button onClick={() => setSession({ cut: {} })}>{t("proj.resetCut")}</button>
        </div>
        <ul className="piecelist">
          {d.pieces.map((p) => {
            const c = parseCut(p.cut);
            const done = session.cut[p.code] ?? 0;
            const fold = !!openFold(p);
            return (
              <li key={p.code} className={done >= c.count ? "done" : undefined}>
                <label>
                  <input
                    type="checkbox"
                    checked={session.selected.includes(p.code)}
                    data-testid={`sel-${p.code}`}
                    onChange={(e) =>
                      setSession({
                        selected: e.target.checked
                          ? [...session.selected, p.code]
                          : session.selected.filter((x) => x !== p.code),
                        positions: {},
                        set: 0,
                      })
                    }
                  />{" "}
                  {p.code} {p.name}
                </label>{" "}
                <span className="hint">{t("proj.cutCount", { done, count: c.count })}</span>
                {fold && (
                  <label className="hint">
                    {" "}
                    <input
                      type="checkbox"
                      checked={session.opened.includes(p.code)}
                      onChange={(e) =>
                        setSession({
                          opened: e.target.checked
                            ? [...session.opened, p.code]
                            : session.opened.filter((x) => x !== p.code),
                          positions: {},
                        })
                      }
                    />{" "}
                    {t("proj.openFold")}
                  </label>
                )}
              </li>
            );
          })}
        </ul>
        <div className="row">
          <button
            className="primary"
            disabled={!pj.corners}
            onClick={() => setOpen("cut")}
            data-testid="open-projector"
          >
            {t("proj.open")}
          </button>
          {!gridOk && <span className="warn">{t("proj.gridFirst")}</span>}
        </div>
        <p className="hint">{t("proj.keys")}</p>
      </section>
      {open && (
        <Overlay
          mode={open}
          setMode={setOpen}
          pieces={d.pieces}
          size={d.size}
          session={session}
          setSession={setSession}
          warning={notConfirmedText(ds)}
        />
      )}
    </div>
  );
}

function Overlay(props: {
  mode: Mode;
  setMode(m: Mode | null): void;
  pieces: Piece[];
  size: string;
  session: CutSession;
  setSession(p: Partial<CutSession>): void;
  /** Shown in the projection whenever it is set; never hidden (plan section 5.5). */
  warning: string | null;
}) {
  const { t } = useTranslation();
  const pj = useStudio((s) => s.projector);
  const setProjector = useStudio((s) => s.setProjector);
  const { mode, session, setSession } = props;
  const [, setTick] = useState(0);
  const [corners, setCorners] = useState<Pt[]>(() =>
    pj.corners && pj.screen === screenKey() ? pj.corners : defaultCorners(pj.areaW, pj.areaH),
  );
  const [dragCorner, setDragCorner] = useState(-1);
  const [active, setActive] = useState<string | null>(null);
  const [fade, setFade] = useState(false);
  const [grid, setGrid] = useState<Record<GridSpot, string>>({
    centre: "",
    topLeft: "",
    topRight: "",
    bottomRight: "",
    bottomLeft: "",
  });
  const drag = useRef<{ code: string; start: Pt; place: Place } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const r = () => setTick((x) => x + 1);
    window.addEventListener("resize", r);
    return () => window.removeEventListener("resize", r);
  }, []);

  const W = pj.areaW;
  const Hh = pj.areaH;
  const H: H3 = homography(
    [
      [0, 0],
      [W, 0],
      [W, Hh],
      [0, Hh],
    ],
    corners,
  );
  const Hinv = invert(H);
  const u = pj.usable;
  const usableBox: Box = [u.x, u.y, u.x + u.w, u.y + u.h];

  // pieces in this session: opened fold pieces replace their halves
  const pool = props.pieces
    .filter((p) => session.selected.includes(p.code))
    .map((p) => (session.opened.includes(p.code) ? (openFold(p) ?? p) : p));
  const byCode = new Map(pool.map((p) => [p.code, p]));
  const sets = pieceSets(pool, usableBox);
  const tooBig = pool.filter((p) => !fitsArea(p, usableBox));
  const setIdx = Math.min(session.set, Math.max(0, sets.length - 1));
  const single = session.single ? (byCode.get(session.single) ?? null) : null;

  // what is on the table now: placements in table cm
  let shown: { p: Piece; place: Place }[] = [];
  let sectionInfo = "";
  let sec: ReturnType<typeof sections> | null = null;
  if (single) {
    const base = session.positions[single.code] ?? { tx: 0, ty: 0, rot: 0, mirror: false };
    if (!fitsArea(single, usableBox)) {
      sec = sections(single, base.rot, base.mirror, usableBox);
      const n = sec.cols * sec.rows;
      const k = ((session.section % n) + n) % n;
      shown = [{ p: single, place: { ...base, ...sectionShift(sec, k, usableBox) } }];
      sectionInfo = t("proj.section", { name: sectionName(sec, k), rows: sec.rows, cols: sec.cols });
    } else {
      // single-piece mode: the others move aside (they are not drawn)
      shown = [{ p: single, place: base }];
    }
  } else if (sets.length) {
    shown = sets[setIdx].items.map((it) => ({
      p: byCode.get(it.code)!,
      place: session.positions[it.code] ?? it.place,
    }));
  }
  const polys = shown.map((s) => s.p.outline.map(placeMap(s.place)));
  const bad = new Set<number>();
  if (!sec)
    polys.forEach((q, i) => {
      const [x0, y0, x1, y1] = bounds(q);
      if (x0 < usableBox[0] - 1e-6 || y0 < usableBox[1] - 1e-6 || x1 > usableBox[2] + 1e-6 || y1 > usableBox[3] + 1e-6)
        bad.add(i);
      polys.forEach((r, j) => j > i && polygonsOverlap(q, r) && (bad.add(i), bad.add(j)));
    });

  const toTable = (e: { clientX: number; clientY: number }): Pt => apply(Hinv, [e.clientX, e.clientY]);
  const placeOf = (code: string) => shown.find((s) => s.p.code === code)?.place;
  const setPlace = (code: string, place: Place) => setSession({ positions: { ...session.positions, [code]: place } });
  const centreSingle = (p: Piece, rot: number, mirror: boolean): Place => {
    const [bx0, by0, bx1, by1] = placedBounds(p.outline, rot, mirror);
    return { rot, mirror, tx: u.x + u.w / 2 - (bx0 + bx1) / 2, ty: u.y + u.h / 2 - (by0 + by1) / 2 };
  };
  const target = single?.code ?? active;
  const turn = (deg: number) => {
    if (!target) return;
    const pl = placeOf(target);
    const p = byCode.get(target);
    if (!pl || !p) return;
    // turn about the piece centre
    const c = placeMap(pl)(centroid(p.outline));
    const rot = (((pl.rot + deg) % 360) + 360) % 360;
    const q = placeMap({ ...pl, rot, tx: 0, ty: 0 })(centroid(p.outline));
    setPlace(
      target,
      sec ? { ...(session.positions[target] ?? pl), rot } : { ...pl, rot, tx: c[0] - q[0], ty: c[1] - q[1] },
    );
  };
  const mirror = () => {
    if (!target) return;
    const pl = placeOf(target);
    const p = byCode.get(target);
    if (!pl || !p) return;
    const c = placeMap(pl)(centroid(p.outline));
    const q = placeMap({ ...pl, mirror: !pl.mirror, tx: 0, ty: 0 })(centroid(p.outline));
    setPlace(target, { ...pl, mirror: !pl.mirror, tx: c[0] - q[0], ty: c[1] - q[1] });
  };
  const markCut = () => {
    if (!target) return;
    const n = parseCut(props.pieces.find((p) => p.code === target)!.cut).count;
    const done = session.cut[target] ?? 0;
    setSession({ cut: { ...session.cut, [target]: done >= n ? 0 : done + 1 } });
  };
  const chooseSingle = (code: string | null) => {
    if (!code) return setSession({ single: null, section: 0 });
    const p = byCode.get(code)!;
    const fits = fitsArea(p, usableBox);
    const rot = fits && placedBounds(p.outline, 0, false)[2] - placedBounds(p.outline, 0, false)[0] > u.w ? 90 : 0;
    setSession({
      single: code,
      section: 0,
      positions: {
        ...session.positions,
        [code]: fits ? centreSingle(p, rot, false) : { tx: 0, ty: 0, rot: 0, mirror: false },
      },
    });
  };
  /** Next or previous section of a large piece, or next or previous set of pieces. */
  const step = (dir: number) => {
    if (sec) setSession({ section: session.section + dir });
    else setSession({ set: (setIdx + dir + sets.length) % Math.max(1, sets.length), positions: {} });
  };
  const close = () => {
    props.setMode(null);
    if (document.fullscreenElement) void document.exitFullscreen();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      const k = e.key;
      const big = e.shiftKey ? 10 : 1;
      if (k === "Escape") return close();
      if (mode === "calibrate" && k.startsWith("Arrow") && dragCorner >= 0) {
        const c = corners.map((p) => [...p] as Pt);
        const s = e.shiftKey ? 10 : 1;
        if (k === "ArrowLeft") c[dragCorner][0] -= s;
        if (k === "ArrowRight") c[dragCorner][0] += s;
        if (k === "ArrowUp") c[dragCorner][1] -= s;
        if (k === "ArrowDown") c[dragCorner][1] += s;
        setCorners(c);
        e.preventDefault();
        return;
      }
      if (mode !== "cut") return;
      if (k.startsWith("Arrow") && target && !sec) {
        const pl = placeOf(target);
        if (!pl) return;
        const dx = k === "ArrowLeft" ? -big : k === "ArrowRight" ? big : 0;
        const dy = k === "ArrowUp" ? -big : k === "ArrowDown" ? big : 0;
        setPlace(target, { ...pl, tx: pl.tx + dx, ty: pl.ty + dy });
      } else if (k === "r" || k === "R") turn(90);
      else if (k === "]") turn(pj.rotateStep * (e.shiftKey ? 2 : 1));
      else if (k === "[") turn(-pj.rotateStep * (e.shiftKey ? 2 : 1));
      else if (k === "m" || k === "M") mirror();
      else if (k === "x" || k === "X") markCut();
      else if (k === " ") setFade((f) => !f);
      else if (k === "n" || k === "N") step(1);
      else if (k === "b" || k === "B") step(-1);
      else if (k === "+" || k === "=") setProjector({ lineWidth: Math.min(8, pj.lineWidth + 0.5) });
      else if (k === "-") setProjector({ lineWidth: Math.max(0.5, pj.lineWidth - 0.5) });
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---------------------------------------------------------------- drawing in screen pixels
  const lw = pj.lineWidth;
  const T = (q: Pt) => apply(H, q);
  const line = (pts: Pt[], stroke: string, width: number, dash?: string, closed = false) =>
    `M${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("L")}${closed ? "Z" : ""}|${stroke}|${width}|${dash ?? ""}`;
  const dense = (a: Pt, b: Pt, n = 24): Pt[] =>
    Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  const paths: string[] = [];
  const texts: { x: number; y: number; size: number; text: string; color: string; angle?: number }[] = [];
  const rect = (b: Box): Pt[] => [
    ...dense([b[0], b[1]], [b[2], b[1]]),
    ...dense([b[2], b[1]], [b[2], b[3]]),
    ...dense([b[2], b[3]], [b[0], b[3]]),
    ...dense([b[0], b[3]], [b[0], b[1]]),
  ];
  paths.push(
    line(
      rect([0, 0, W, Hh]).map(T),
      mode === "calibrate" ? "#ffd400" : "#555",
      mode === "calibrate" ? 2 : 1,
      mode === "calibrate" ? undefined : "6,6",
      true,
    ),
  );
  paths.push(line(rect(usableBox).map(T), "#888", 1, "2,4", true));
  if (mode === "calibrate" || mode === "grid") {
    const b: Box = mode === "calibrate" ? [0, 0, W, Hh] : usableBox;
    for (let x = b[0]; x <= b[2] + 1e-6; x += 10) paths.push(line(dense([x, b[1]], [x, b[3]]).map(T), "#3a7", 1));
    for (let y = b[1]; y <= b[3] + 1e-6; y += 10) paths.push(line(dense([b[0], y], [b[2], y]).map(T), "#3a7", 1));
  }
  if (mode === "grid") {
    const spots = gridSpots(u);
    for (const s of GRID_SPOTS) {
      const [x, y] = spots[s];
      paths.push(line(rect([x, y, x + 10, y + 10]).map(T), "#ff0", 3, undefined, true));
      const c = T([x + 5, y + 5]);
      texts.push({ x: c[0], y: c[1], size: 14, text: t(`proj.spot.${s}`), color: "#ff0" });
    }
  }
  if (mode === "cut") {
    const kindColor: Record<string, string> = {
      cut: "#fff",
      sew: "#999",
      fold: "#3cf",
      place: "#f0f",
      gather: "#6d6",
      adjust: "#fa0",
      grain: "#fff",
      notch: "#fff",
    };
    shown.forEach(({ p, place }, i) => {
      const V = placeMap(place);
      const PT = (q: Pt) => T(V(q));
      const doneAll = (session.cut[p.code] ?? 0) >= parseCut(p.cut).count;
      // on the table: the first three label lines (code and name, size, cut); the engine's small notes stay in print
      const label = pieceLabel(p, props.size);
      const shapes: Shape[] = pieceShapes({ ...p, labels: [] }, { lines: label.lines.slice(0, 3) });
      const dim = doneAll ? 0.25 : 1;
      for (const s of shapes) {
        if (s.type === "text") {
          const q = PT(s.at);
          const ex = PT([s.at[0] + (place.mirror ? -1 : 1), s.at[1]]);
          const sc = localScale(H, V(s.at))[0];
          const angle = (Math.atan2(ex[1] - q[1], ex[0] - q[0]) * 180) / Math.PI;
          texts.push({
            x: q[0],
            y: q[1],
            size: Math.max(9, Math.min(28, s.size * sc)),
            text: s.text,
            color: `rgba(255,255,255,${dim})`,
            angle,
          });
        } else if (s.type === "circle") {
          paths.push(line(dense([s.c[0] - s.r, s.c[1]], [s.c[0] + s.r, s.c[1]], 2).map(PT), kindColor[s.kind], lw));
        } else {
          const color =
            bad.has(i) && s.kind === "cut"
              ? "#f33"
              : p.code === target && s.kind === "cut"
                ? "#ff0"
                : kindColor[s.kind];
          const dash =
            s.kind === "sew"
              ? `${3 * lw},${2 * lw}`
              : s.kind === "fold"
                ? `${4 * lw},${2 * lw},${lw},${2 * lw}`
                : s.kind === "place" || s.kind === "gather"
                  ? `${lw},${2 * lw}`
                  : undefined;
          paths.push(
            line(
              s.pts.map(PT),
              doneAll ? "#444" : color,
              s.kind === "cut" ? lw : Math.max(1, lw * 0.6),
              dash,
              s.closed,
            ),
          );
        }
      }
      if (sec) {
        // chalk crosses every 10 cm, fixed to the piece, to line up the next section
        const [bx0, by0, bx1, by1] = p.bounds;
        for (let x = Math.ceil(bx0 / 10) * 10; x <= bx1; x += 10)
          for (let y = Math.ceil(by0 / 10) * 10; y <= by1; y += 10) {
            paths.push(
              line(
                (
                  [
                    [x - 0.6, y],
                    [x + 0.6, y],
                  ] as Pt[]
                ).map(PT),
                "#fd0",
                1,
              ),
            );
            paths.push(
              line(
                (
                  [
                    [x, y - 0.6],
                    [x, y + 0.6],
                  ] as Pt[]
                ).map(PT),
                "#fd0",
                1,
              ),
            );
          }
      }
    });
  }

  const status =
    mode === "cut"
      ? single
        ? `${single.code} ${single.name}${sectionInfo ? " · " + sectionInfo : ""}`
        : t("proj.setInfo", { n: setIdx + 1, total: sets.length, big: tooBig.length })
      : "";

  return (
    <div className={`overlay${fade ? " faded" : ""}`} data-testid="overlay">
      {props.warning && (
        <p className="projwarn" data-testid="proj-not-confirmed">
          {props.warning}
        </p>
      )}
      <svg
        ref={svgRef}
        className="projsvg"
        viewBox={`0 0 ${window.innerWidth} ${window.innerHeight}`}
        onPointerDown={(e) => {
          if (mode === "calibrate") {
            const i = corners.findIndex(([x, y]) => Math.hypot(x - e.clientX, y - e.clientY) < 40);
            if (i >= 0) {
              setDragCorner(i);
              svgRef.current!.setPointerCapture(e.pointerId);
            }
            return;
          }
          if (mode !== "cut" || sec) return;
          const q = toTable(e);
          const hit = shown.find((s) => {
            const poly = s.p.outline.map(placeMap(s.place));
            const [x0, y0, x1, y1] = bounds(poly);
            return q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1;
          });
          setActive(hit?.p.code ?? null);
          if (hit) {
            drag.current = { code: hit.p.code, start: q, place: hit.place };
            svgRef.current!.setPointerCapture(e.pointerId);
          }
        }}
        onPointerMove={(e) => {
          if (mode === "calibrate" && dragCorner >= 0 && e.buttons) {
            setCorners(corners.map((c, i) => (i === dragCorner ? [e.clientX, e.clientY] : c)));
            return;
          }
          const dr = drag.current;
          if (!dr) return;
          const q = toTable(e);
          setPlace(dr.code, {
            ...dr.place,
            tx: Math.round((dr.place.tx + q[0] - dr.start[0]) * 10) / 10,
            ty: Math.round((dr.place.ty + q[1] - dr.start[1]) * 10) / 10,
          });
        }}
        onPointerUp={() => (drag.current = null)}
      >
        <rect width="100%" height="100%" fill="#000" />
        {paths.map((s, i) => {
          const [dd, stroke, width, dash] = s.split("|");
          return (
            <path key={i} d={dd} fill="none" stroke={stroke} strokeWidth={width} strokeDasharray={dash || undefined} />
          );
        })}
        {texts.map((x, i) => (
          <text
            key={i}
            x={x.x}
            y={x.y}
            fontSize={x.size}
            fill={x.color}
            textAnchor="middle"
            transform={x.angle ? `rotate(${x.angle.toFixed(2)} ${x.x.toFixed(1)} ${x.y.toFixed(1)})` : undefined}
          >
            {x.text}
          </text>
        ))}
        {mode === "calibrate" &&
          corners.map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={i === dragCorner ? 14 : 10}
              fill="none"
              stroke="#fff"
              strokeWidth="3"
              data-testid={`corner-${i}`}
            />
          ))}
      </svg>
      <div className="projbar">
        {mode === "calibrate" && (
          <>
            <span>{t("proj.calibHelp", { w: W, h: Hh })}</span>
            <button
              className="primary"
              data-testid="save-calibration"
              onClick={() => {
                setProjector({ corners, screen: screenKey(), grid: null });
                props.setMode(null);
              }}
            >
              {t("proj.saveCalibration")}
            </button>
            <button onClick={() => setCorners(defaultCorners(W, Hh))}>{t("proj.resetCorners")}</button>
          </>
        )}
        {mode === "grid" && (
          <>
            <span>{t("proj.gridMeasure")}</span>
            {GRID_SPOTS.map((s) => (
              <label key={s}>
                {t(`proj.spot.${s}`)}{" "}
                <input
                  type="number"
                  step="0.1"
                  className="short"
                  value={grid[s]}
                  data-testid={`spot-${s}`}
                  onChange={(e) => setGrid({ ...grid, [s]: e.target.value })}
                />
              </label>
            ))}
            <button
              className="primary"
              data-testid="save-grid"
              onClick={() => {
                const results: GridResult[] = GRID_SPOTS.filter((s) => grid[s] !== "").map((s) => ({
                  name: s,
                  measuredMm: parseFloat(grid[s]),
                }));
                setProjector({
                  grid: { date: new Date().toISOString().slice(0, 10), usable: JSON.stringify(u), results },
                });
                props.setMode(null);
              }}
            >
              {t("proj.saveGrid")}
            </button>
          </>
        )}
        {mode === "cut" && (
          <>
            <select
              value={single?.code ?? ""}
              onChange={(e) => chooseSingle(e.target.value || null)}
              data-testid="single"
            >
              <option value="">{t("proj.allInSet")}</option>
              {pool.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} {p.name}
                  {fitsArea(p, usableBox) ? "" : ` (${t("proj.inSections")})`}
                </option>
              ))}
            </select>
            <span data-testid="proj-status">{status}</span>
            <button onClick={() => step(-1)}>◀</button>
            <button onClick={() => step(1)}>▶</button>
            <button onClick={() => turn(90)}>{t("proj.turn90")}</button>
            <button onClick={() => turn(-pj.rotateStep)}>−{pj.rotateStep}°</button>
            <button onClick={() => turn(pj.rotateStep)}>+{pj.rotateStep}°</button>
            <button onClick={mirror}>{t("proj.mirror")}</button>
            <button onClick={markCut} disabled={!target}>
              {t("proj.markCut")}
            </button>
            <button onClick={() => setFade(!fade)}>{t("proj.fade")}</button>
            <button onClick={() => setSession({ positions: {} })}>{t("proj.relayout")}</button>
            <button
              onClick={() =>
                (document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
                ).catch(() => undefined)
              }
            >
              {t("proj.fullscreen")}
            </button>
          </>
        )}
        <button onClick={close}>{t("proj.close")}</button>
      </div>
    </div>
  );
}
