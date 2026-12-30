import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DraftState } from "../../app/draft";
import { useStudio } from "../../app/store";
import { notConfirmedPrintText } from "../../app/flags";
import type { Piece, Pt } from "../../engine/types";
import { bounds, placeMap, placeTransform, placedBounds } from "../../pattern/geometry";
import { shapesFor } from "../../pattern/labels";
import { ShapesSvg } from "../../pattern/PieceSvg";
import { downloadBlob, downloadText } from "../../pattern/svg";
import {
  fitRotation,
  isRectangle,
  pageGeometry,
  planJob,
  type Sheet,
  sheetIssues,
  squarePosition,
  SQUARE,
} from "./layout";
import { buildPages } from "./pages";
import { buildPdf } from "./pdf";
import { pageSvg } from "./render";
import { ISO_PAGES, type PageId, type PrintSettings, pageSizeOf, squareOk, SQUARE_TOLERANCE_MM } from "./settings";

const PAGES: PageId[] = ["A4", "A3", "A2", "A1", "A0", "custom"];

export function PrintView({ ds }: { ds: DraftState }) {
  const { t } = useTranslation();
  const s = useStudio((x) => x.print);
  const setPrint = useStudio((x) => x.setPrint);
  const d = ds.draft;
  const [exclude, setExclude] = useState<Set<string>>(new Set());
  const [dimsChoice, setDimsChoice] = useState<Record<string, boolean>>({});
  const [pw, ph] = pageSizeOf(s);
  const pieces = useMemo(() => d?.pieces.filter((p) => !exclude.has(p.code)) ?? [], [d, exclude]);
  const byCode = useMemo(() => new Map((d?.pieces ?? []).map((p) => [p.code, p])), [d]);
  // a rectangle that does not fit one page defaults to cutting dimensions; the user can change it
  const probe = pageGeometry(Math.min(pw, ph), Math.max(pw, ph), s.margin);
  const dims = new Set(
    pieces
      .filter(
        (p) =>
          isRectangle(p) &&
          (dimsChoice[p.code] ??
            (fitRotation(p, probe) === null &&
              fitRotation(p, {
                ...probe,
                content: [probe.content[1], probe.content[0], probe.content[3], probe.content[2]],
              }) === null)),
      )
      .map((p) => p.code),
  );
  const dimsKey = [...dims].sort().join(",");
  const plan = useMemo(
    () =>
      planJob({
        pieces,
        pageW: pw,
        pageH: ph,
        orientation: s.orientation,
        margin: s.margin,
        overlap: s.overlap,
        gap: s.gap,
        dims: new Set(dimsKey ? dimsKey.split(",") : []),
      }),
    [pieces, pw, ph, s.orientation, s.margin, s.overlap, s.gap, dimsKey],
  );
  // the user's edits belong to one proposed plan; a new plan (other pieces or page settings) starts again
  const [edit, setEdit] = useState<{ plan: typeof plan; sheets: Sheet[] } | null>(null);
  const sheets = edit && edit.plan === plan ? edit.sheets : plan.sheets;
  const setSheets = (f: Sheet[] | ((s: Sheet[]) => Sheet[])) =>
    setEdit({ plan, sheets: typeof f === "function" ? f(sheets) : f });
  const [sel, setSel] = useState<{ sheet: number; code: string } | null>(null);

  if (!d) return null;
  const g = plan.geometry;
  const issues = sheets.flatMap((sh) => sheetIssues(sh, byCode, g));
  const pages = buildPages({
    title: `${d.design} ${d.title}`,
    size: d.size,
    geometry: g,
    sheets,
    tiles: plan.tiles,
    dims: plan.dims,
    byCode,
    shapesOf: (p) => shapesFor(p, d.size),
    warning: notConfirmedPrintText(ds) ?? undefined,
  });
  const pageName = s.page === "custom" ? `${s.customW} × ${s.customH} cm` : s.page;
  const result = [...s.results].reverse().find((r) => r.printer === s.printer && r.page === pageName);

  const update = (p: Partial<PrintSettings>) => {
    const next = { ...s, ...p };
    setPrint({
      ...p,
      lastPage: { ...s.lastPage, [next.printer]: { page: next.page, customW: next.customW, customH: next.customH } },
    });
  };
  const editSheet = (i: number, f: (sh: Sheet) => Sheet) =>
    setSheets((all) => all.map((sh, k) => (k === i ? f(sh) : sh)));
  const moveItem = (from: number, code: string, to: number) =>
    setSheets((all) => {
      const it = all[from].items.find((x) => x.code === code)!;
      const next = all.map((sh, k) => (k === from ? { items: sh.items.filter((x) => x.code !== code) } : sh));
      if (to >= next.length) next.push({ items: [] });
      next[to] = { items: [...next[to].items, it] };
      setSel({ sheet: to, code });
      return next;
    });
  const rotateSel = () => {
    if (!sel) return;
    editSheet(sel.sheet, (sh) => ({
      items: sh.items.map((it) => {
        if (it.code !== sel.code) return it;
        const p = byCode.get(it.code)!;
        const [x0, y0] = bounds(p.outline.map(placeMap(it.place)));
        const rot = (it.place.rot + 90) % 360;
        const [bx0, by0] = placedBounds(p.outline, rot, it.place.mirror);
        return { ...it, place: { ...it.place, rot, tx: x0 - bx0, ty: y0 - by0 } };
      }),
    }));
  };
  const nudge = (dx: number, dy: number) =>
    sel &&
    editSheet(sel.sheet, (sh) => ({
      items: sh.items.map((it) =>
        it.code === sel.code ? { ...it, place: { ...it.place, tx: it.place.tx + dx, ty: it.place.ty + dy } } : it,
      ),
    }));

  return (
    <div className="print">
      <section className="panel">
        <h2>{t("print.title")}</h2>
        <p className="hint">{t("print.intro")}</p>
        <div className="row">
          <label>
            {t("print.printer")}{" "}
            <input
              list="printers"
              value={s.printer}
              onChange={(e) => {
                const last = s.lastPage[e.target.value];
                setPrint({ printer: e.target.value, ...(last ?? {}) });
              }}
            />
            <datalist id="printers">
              {Object.keys(s.lastPage).map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>
          <label>
            {t("print.page")}{" "}
            <select value={s.page} onChange={(e) => update({ page: e.target.value as PageId })} data-testid="page-size">
              {PAGES.map((p) => (
                <option key={p} value={p}>
                  {p === "custom" ? t("print.custom") : `${p} (${ISO_PAGES[p][0]} × ${ISO_PAGES[p][1]} cm)`}
                </option>
              ))}
            </select>
          </label>
          {s.page === "custom" && (
            <>
              <label>
                {t("print.customW")}{" "}
                <input
                  type="number"
                  className="short"
                  step="0.1"
                  min="10"
                  value={s.customW}
                  onChange={(e) => update({ customW: +e.target.value })}
                />
              </label>
              <label>
                {t("print.customH")}{" "}
                <input
                  type="number"
                  className="short"
                  step="0.1"
                  min="10"
                  value={s.customH}
                  onChange={(e) => update({ customH: +e.target.value })}
                />
              </label>
            </>
          )}
          <label>
            {t("print.orientation")}{" "}
            <select
              value={s.orientation}
              onChange={(e) => setPrint({ orientation: e.target.value as PrintSettings["orientation"] })}
            >
              <option value="auto">{t("print.auto")}</option>
              <option value="portrait">{t("print.portrait")}</option>
              <option value="landscape">{t("print.landscape")}</option>
            </select>
          </label>
          <label>
            {t("print.margin")}{" "}
            <input
              type="number"
              className="short"
              step="0.1"
              min="0"
              value={s.margin}
              onChange={(e) => setPrint({ margin: +e.target.value })}
            />
          </label>
          <label>
            {t("print.overlap")}{" "}
            <input
              type="number"
              className="short"
              step="0.1"
              min="0.5"
              value={s.overlap}
              onChange={(e) => setPrint({ overlap: +e.target.value })}
            />
          </label>
          <label>
            {t("print.gap")}{" "}
            <input
              type="number"
              className="short"
              step="0.1"
              min="0"
              value={s.gap}
              onChange={(e) => setPrint({ gap: +e.target.value })}
            />
          </label>
        </div>
        <details>
          <summary>
            {t("print.pieces")} ({pieces.length}/{d.pieces.length})
          </summary>
          <div className="row">
            <button onClick={() => setExclude(new Set())}>{t("print.all")}</button>
            <button onClick={() => setExclude(new Set(d.pieces.map((p) => p.code)))}>{t("print.none")}</button>
          </div>
          <ul className="piecelist">
            {d.pieces.map((p) => (
              <li key={p.code}>
                <label>
                  <input
                    type="checkbox"
                    checked={!exclude.has(p.code)}
                    onChange={(e) => {
                      const n = new Set(exclude);
                      if (e.target.checked) n.delete(p.code);
                      else n.add(p.code);
                      setExclude(n);
                    }}
                  />{" "}
                  {p.code} {p.name}
                </label>
                {isRectangle(p) && !exclude.has(p.code) && (
                  <label className="hint">
                    {" "}
                    <input
                      type="checkbox"
                      checked={dims.has(p.code)}
                      onChange={(e) => setDimsChoice({ ...dimsChoice, [p.code]: e.target.checked })}
                      data-testid={`dims-${p.code}`}
                    />{" "}
                    {t("print.asDims")}
                  </label>
                )}
              </li>
            ))}
          </ul>
        </details>
        <p data-testid="print-summary">
          {t("print.summary", {
            pages: pages.length,
            sheets: sheets.length,
            tiles: pages.filter((p) => p.kind === "tile").length,
            maps: pages.filter((p) => p.kind === "map").length,
          })}
        </p>
        {issues.length > 0 && (
          <div className="flag err">
            {t("print.issues")}
            <ul>
              {issues.map((i, k) => (
                <li key={k}>
                  {i.kind === "outside"
                    ? t("print.outside", { code: i.code })
                    : t("print.overlapIssue", { code: i.code, other: i.other })}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="row">
          <button
            className="primary"
            disabled={issues.length > 0 || !pages.length}
            data-testid="download-pdf"
            onClick={() => {
              const bytes = buildPdf(pages, `${d.design} ${d.title} ${d.size}`);
              downloadBlob(
                `${d.design}_${d.size}_${pageName.replace(/\W+/g, "")}_1to1.pdf`,
                new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }),
              );
            }}
          >
            {t("print.downloadPdf")}
          </button>
          <span className="hint">{t("print.printHint")}</span>
        </div>
        <div className="row">
          <label>
            {t("print.result")} <input type="number" step="0.1" className="short" id="squareResult" />
          </label>
          <button
            onClick={() => {
              const el = document.getElementById("squareResult") as HTMLInputElement;
              const mm = parseFloat(el.value);
              if (mm > 0)
                setPrint({
                  results: [
                    ...s.results,
                    { printer: s.printer, page: pageName, measuredMm: mm, date: new Date().toISOString().slice(0, 10) },
                  ],
                });
            }}
          >
            {t("print.recordResult")}
          </button>
          {result && (
            <span className={squareOk(result.measuredMm) ? "ok" : "err"}>
              {t(squareOk(result.measuredMm) ? "print.resultOk" : "print.resultBad", {
                printer: result.printer,
                page: result.page,
                mm: result.measuredMm,
                date: result.date,
                tol: SQUARE_TOLERANCE_MM,
              })}
            </span>
          )}
        </div>
      </section>

      {sheets.length > 0 && (
        <section className="panel">
          <h2>{t("print.sheets")}</h2>
          <div className="row">
            <span className="hint">{sel ? t("print.selected", { code: sel.code }) : t("print.selectHint")}</span>
            <button disabled={!sel} onClick={rotateSel}>
              {t("print.rotate")}
            </button>
            <label>
              {t("print.moveTo")}{" "}
              <select disabled={!sel} value="" onChange={(e) => sel && moveItem(sel.sheet, sel.code, +e.target.value)}>
                <option value="" disabled>
                  …
                </option>
                {sheets.map((_, i) => (
                  <option key={i} value={i}>
                    {t("print.sheetName", { n: i + 1 })}
                  </option>
                ))}
                <option value={sheets.length}>{t("print.newSheet")}</option>
              </select>
            </label>
            <button onClick={() => setSheets([...sheets, { items: [] }])}>{t("print.addSheet")}</button>
            <button onClick={() => setSheets(sheets.filter((sh) => sh.items.length))}>{t("print.removeSheet")}</button>
            <button onClick={() => setSheets(plan.sheets)}>{t("print.resetLayout")}</button>
            <span className="hint">{t("print.nudge")}</span>
          </div>
          <div className="sheets">
            {sheets.map((sh, i) => (
              <SheetEditor
                key={i}
                index={i}
                sheet={sh}
                g={g}
                byCode={byCode}
                size={d.size}
                selected={sel?.sheet === i ? sel.code : null}
                onSelect={(code) => setSel(code ? { sheet: i, code } : null)}
                onMove={(code, tx, ty) =>
                  editSheet(i, (x) => ({
                    items: x.items.map((it) => (it.code === code ? { ...it, place: { ...it.place, tx, ty } } : it)),
                  }))
                }
                onNudge={nudge}
              />
            ))}
          </div>
        </section>
      )}
      <PagePreview pages={pages} name={`${d.design}_${d.size}`} />
    </div>
  );
}

function SheetEditor(props: {
  index: number;
  sheet: Sheet;
  g: ReturnType<typeof pageGeometry>;
  byCode: Map<string, Piece>;
  size: string;
  selected: string | null;
  onSelect(code: string | null): void;
  onMove(code: string, tx: number, ty: number): void;
  onNudge(dx: number, dy: number): void;
}) {
  const { t } = useTranslation();
  const { sheet, g, byCode } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ code: string; start: Pt; tx: number; ty: number } | null>(null);
  const toCm = (e: React.PointerEvent): Pt => {
    const m = svgRef.current!.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    return [p.x, p.y];
  };
  const issues = sheetIssues(sheet, byCode, g);
  const bad = new Set(issues.map((i) => i.code));
  const sq = squarePosition(sheet, byCode, g);
  const [cx0, cy0, cx1, cy1] = g.content;
  return (
    <figure className="sheet">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${g.w} ${g.h}`}
        tabIndex={0}
        data-testid={`sheet-${props.index}`}
        onKeyDown={(e) => {
          const k = e.shiftKey ? 10 : 1;
          const dx = e.key === "ArrowLeft" ? -k : e.key === "ArrowRight" ? k : 0;
          const dy = e.key === "ArrowUp" ? -k : e.key === "ArrowDown" ? k : 0;
          if (dx || dy) {
            e.preventDefault();
            props.onNudge(dx, dy);
          }
        }}
        onPointerMove={(e) => {
          const dr = drag.current;
          if (!dr) return;
          const [x, y] = toCm(e);
          props.onMove(
            dr.code,
            Math.round((dr.tx + x - dr.start[0]) * 10) / 10,
            Math.round((dr.ty + y - dr.start[1]) * 10) / 10,
          );
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerDown={(e) => {
          if (e.target === svgRef.current) props.onSelect(null);
        }}
      >
        <rect width={g.w} height={g.h} fill="#fff" stroke="#999" vectorEffect="non-scaling-stroke" />
        <rect
          x={cx0}
          y={cy0}
          width={cx1 - cx0}
          height={cy1 - cy0}
          fill="none"
          stroke="#bbb"
          strokeDasharray="4 3"
          vectorEffect="non-scaling-stroke"
        />
        {sq && (
          <rect
            x={sq[0]}
            y={sq[1]}
            width={SQUARE}
            height={SQUARE}
            fill="none"
            stroke="#111"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {sheet.items.map((it) => {
          const p = byCode.get(it.code)!;
          return (
            <g
              key={it.code}
              transform={placeTransform(it.place)}
              className={`sheetpiece${props.selected === it.code ? " sel" : ""}${bad.has(it.code) ? " bad" : ""}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId);
                props.onSelect(it.code);
                drag.current = { code: it.code, start: toCm(e), tx: it.place.tx, ty: it.place.ty };
              }}
            >
              <ShapesSvg shapes={shapesFor(p, props.size, { sewing: false, placement: false })} scale={1} />
            </g>
          );
        })}
      </svg>
      <figcaption>
        {t("print.sheetName", { n: props.index + 1 })}
        {!sq && sheet.items.length > 0 && <span className="hint"> · {t("print.noSquare")}</span>}
      </figcaption>
    </figure>
  );
}

function PagePreview({ pages, name }: { pages: ReturnType<typeof buildPages>; name: string }) {
  const { t } = useTranslation();
  const [i, setI] = useState(0);
  const k = Math.min(i, pages.length - 1);
  if (k < 0) return null;
  const svg = pageSvg(pages[k]);
  return (
    <section className="panel">
      <div className="row">
        <h2>{t("print.preview")}</h2>
        <button onClick={() => setI(Math.max(0, k - 1))}>◀</button>
        <span>{pages[k].header[1]}</span>
        <button onClick={() => setI(Math.min(pages.length - 1, k + 1))}>▶</button>
        <button onClick={() => downloadText(`${name}_page${k + 1}.svg`, svg, "image/svg+xml")}>
          {t("print.downloadSvg")}
        </button>
      </div>
      <div
        className="pagepreview"
        dangerouslySetInnerHTML={{ __html: svg.replace(/ width="[\d.]+mm" height="[\d.]+mm"/, "") }}
      />
    </section>
  );
}
