import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { pyodideEngine } from "../engine/pyodideEngine";
import type { Draft, EngineMeta, Piece, Placement } from "../engine/types";
import type { DraftState } from "../app/draft";
import { engineInput } from "../app/draft";
import { useStudio } from "../app/store";
import { loadMeta } from "../engine/charts";
import { shapesFor } from "./labels";
import { PieceSvg } from "./PieceSvg";
import { downloadText, pieceFileSvg, shapesSvg, svgDocument, testSquareSvg } from "./svg";
import { nestSheets, pageGeometry, squareBox } from "../output/print/layout";
import { bounds, placeMap, placeTransform } from "./geometry";
import { Assembly, SeamChecks } from "../design/CheckPanels";
import { loadSeamNames } from "../engine/charts";

export function PatternView({ ds }: { ds: DraftState }) {
  const { t } = useTranslation();
  const [code, setCode] = useState<string | null>(null);
  const d = ds.draft;
  if (!d) return null;
  const piece = d.pieces.find((p) => p.code === code);
  if (piece) return <PieceDetail d={d} p={piece} onBack={() => setCode(null)} />;
  return (
    <div className="pattern">
      <section className="panel">
        <div className="row">
          <h2>{t("pattern.pieces")}</h2>
          <span className="hint" data-testid="draft-size">
            {t("pattern.sizeLine", { size: d.size })} · {t("pattern.count", { count: d.pieces.length })}
          </span>
          <button onClick={() => downloadSheet(d)}>{t("pattern.downloadAll")}</button>
        </div>
        <div className="cards" data-testid="piece-cards">
          {d.pieces.map((p) => (
            <button key={p.code} className="card" onClick={() => setCode(p.code)} data-testid={`piece-${p.code}`}>
              <PieceSvg piece={p} shapes={shapesFor(p, d.size, { placement: false })} className="thumb" />
              <span className="code">
                {p.code} {p.name}
              </span>
              <span className="meta">
                {p.cut} · {p.fabric}
              </span>
            </button>
          ))}
        </div>
        <p className="hint">{t("pattern.legend")}</p>
      </section>
      <Checks d={d} />
      <SeamChecks d={d} />
      <SewingTables d={d} />
      {d.placements.length > 0 && <Embroidery d={d} />}
      <Construction d={d} />
    </div>
  );
}

function Checks({ d }: { d: Draft }) {
  const { t } = useTranslation();
  return (
    <section className="panel">
      <h2>{t("pattern.checks")}</h2>
      <ul className="checks">
        {d.checks.map((c, i) => (
          <li key={i} className={c.ok ? "ok" : "fail"}>
            {c.text}
          </li>
        ))}
      </ul>
      {d.flags.length > 0 && (
        <>
          <h3>{t("pattern.flags")}</h3>
          <ul className="warn" data-testid="engine-flags">
            {d.flags.map((f, i) => (
              <li key={i} className={f.severity}>
                {f.text}
              </li>
            ))}
          </ul>
        </>
      )}
      {d.warnings.length > 0 && (
        <>
          <h3>{t("pattern.warnings")}</h3>
          <ul className="warn">
            {d.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </>
      )}
      <details>
        <summary>{t("pattern.measurementsUsed")}</summary>
        <table>
          <thead>
            <tr>
              <th>{t("pattern.measurementCol")}</th>
              <th>{t("pattern.valueCol")}</th>
              <th>{t("pattern.sourceCol")}</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(d.measurements).map(([k, m]) => (
              <tr key={k}>
                <td>{m.label}</td>
                <td className="num">{m.value.toFixed(1)}</td>
                <td>{t(`pattern.src.${m.source}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

function SewingTables({ d }: { d: Draft }) {
  const { t } = useTranslation();
  return (
    <section className="panel">
      <h2>{t("pattern.ease")}</h2>
      <table data-testid="ease-table">
        <thead>
          <tr>
            <th>{t("pattern.garmentCol")}</th>
            <th>{t("pattern.locationCol")}</th>
            <th>{t("pattern.bodyCol")}</th>
            <th>{t("pattern.easeCol")}</th>
            <th>{t("pattern.finishedCol")}</th>
          </tr>
        </thead>
        <tbody>
          {d.ease.map((e, i) => (
            <tr key={i}>
              <td>{e.garment}</td>
              <td>{e.location}</td>
              <td className="num">{e.body.toFixed(1)}</td>
              <td className="num">
                {e.ease.toFixed(1)}
                {e.ratio !== undefined && ` (${t("pattern.ratio", { r: e.ratio.toFixed(2) })})`}
              </td>
              <td className="num">{e.finished.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>{t("pattern.fabricNeed")}</h2>
      <table>
        <thead>
          <tr>
            <th>{t("pattern.fabricCol")}</th>
            <th>{t("pattern.widthCol")}</th>
            <th>{t("pattern.lengthCol")}</th>
            <th>{t("pattern.buyCol")}</th>
          </tr>
        </thead>
        <tbody>
          {d.fabrics.map((f) => (
            <tr key={f.fabric}>
              <td>{f.fabric}</td>
              <td className="num">
                {f.width_cm}
                {f.width_source === "guess" && ` (${t("pattern.widthGuess")})`}
              </td>
              <td className="num">{f.length_cm}</td>
              <td className="num">{f.buy_m}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">{t("pattern.fabricNote")}</p>
      <h3>{t("pattern.notions")}</h3>
      <ul>
        {d.notions.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </section>
  );
}

function Embroidery({ d }: { d: Draft }) {
  const { t } = useTranslation();
  const { size, wearers } = useStudio();
  const [msg, setMsg] = useState<string | null>(null);
  const transfer = async (pl: Placement) => {
    try {
      const meta = await loadMeta();
      const w = size.kind === "wearer" ? wearers.find((x) => x.id === size.wearerId) : undefined;
      const m = w ? engineInput(w, meta).m : d.size;
      setMsg(t("engine.loading"));
      const svg = await pyodideEngine.transfer(pl.key, pl.scale, d.design, m);
      downloadText(`${pl.key}_${d.size}_transfer_1to1.svg`, svg, "image/svg+xml");
      setMsg(t("pattern.transferReady"));
    } catch (e) {
      setMsg(t("engine.error", { message: (e as Error).message }));
    }
  };
  return (
    <section className="panel">
      <h2>{t("pattern.embroidery")}</h2>
      <table>
        <thead>
          <tr>
            <th>{t("pattern.embCol")}</th>
            <th>{t("pattern.pieceCol")}</th>
            <th>{t("pattern.scaleCol")}</th>
            <th>{t("pattern.positionCol")}</th>
            <th>{t("pattern.transferCol")}</th>
          </tr>
        </thead>
        <tbody>
          {d.placements.map((pl, i) => (
            <tr key={i}>
              <td>{pl.key}</td>
              <td>{pl.piece}</td>
              <td className="num">
                ×{pl.scale.toFixed(2)} {pl.fits ? "" : `⚠ ${t("pattern.doesNotFit")}`}
              </td>
              <td>
                {pl.anchor}
                {pl.repeat && <br />}
                {pl.repeat}
              </td>
              <td>
                {pl.transfer ? (
                  <button onClick={() => void transfer(pl)}>{t("pattern.transferButton")}</button>
                ) : (
                  t("pattern.transferBooklet")
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {msg && <p className="status">{msg}</p>}
    </section>
  );
}

function useMeta(): { meta: EngineMeta; seams: Record<string, string> } | null {
  const [got, setGot] = useState<{ meta: EngineMeta; seams: Record<string, string> } | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([loadMeta(), loadSeamNames()]).then(
      ([meta, seams]) => live && setGot({ meta, seams }),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  return got;
}

function Construction({ d }: { d: Draft }) {
  const { t } = useTranslation();
  const got = useMeta();
  return (
    <>
      <Assembly d={d} seamNames={got?.seams ?? {}} />
      <section className="panel">
        <h3>{t("pattern.seamFinish")}</h3>
        <ul>
          {(got?.meta.seamFinishes ?? []).map((f) => (
            <li key={f.garment}>
              <b>{f.garment}:</b> {f.text}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function PieceDetail({ d, p, onBack }: { d: Draft; p: Piece; onBack: () => void }) {
  const { t } = useTranslation();
  const shapes = useMemo(() => shapesFor(p, d.size), [p, d.size]);
  const [x0, y0, x1, y1] = p.bounds;
  const notches = p.edges.flatMap((e) => e.notchGroups);
  const folds = p.edges.filter((e) => e.fold).map((e) => e.name);
  return (
    <section className="panel detail">
      <div className="row">
        <button onClick={onBack}>{t("pattern.back")}</button>
        <button onClick={() => downloadText(`${p.code}_${d.size}_1to1.svg`, pieceFileSvg(p, shapes), "image/svg+xml")}>
          {t("pattern.downloadPiece")}
        </button>
      </div>
      <h2>
        {p.code} {p.name}
      </h2>
      <div className="split">
        <PieceSvg piece={p} shapes={shapes} className="big" />
        <dl className="facts">
          <dt>{t("pattern.cut")}</dt>
          <dd>{p.cut}</dd>
          <dt>{t("pattern.fabric")}</dt>
          <dd>{p.fabric}</dd>
          <dt>{t("pattern.seamAllowance")}</dt>
          <dd>
            {p.sa}
            <ul>
              {p.edges.map((e, i) => (
                <li key={i}>
                  {t("pattern.edgeLine", {
                    edge: e.label,
                    sa: e.fold ? t("pattern.fold") : t("pattern.cm", { v: e.sa }),
                    seam: e.seamName,
                    length: e.length.toFixed(1),
                  })}
                </li>
              ))}
            </ul>
          </dd>
          <dt>{t("pattern.notches")}</dt>
          <dd>
            {t("pattern.notchCount", { count: notches.length })}
            <ul data-testid="notch-list">
              {notches.map((n) => (
                <li key={n.id}>
                  {t("pattern.notchLine", {
                    id: n.id,
                    kind: t(`pattern.notchKind.${n.kind}`),
                    mate: n.mate ?? t("pattern.notchNoMate"),
                  })}
                </li>
              ))}
            </ul>
          </dd>
          <dt>{t("pattern.grain")}</dt>
          <dd>{p.grain ? t("pattern.grainYes") : t("pattern.grainNo")}</dd>
          <dt>{t("pattern.fold")}</dt>
          <dd>{folds.length ? t("pattern.foldEdges", { edges: folds.join(", ") }) : t("pattern.foldNone")}</dd>
          {p.note && (
            <>
              <dt>{t("pattern.note")}</dt>
              <dd>{p.note}</dd>
            </>
          )}
          <dd className="hint">{t("pattern.pieceInfo", { w: (x1 - x0).toFixed(1), h: (y1 - y0).toFixed(1) })}</dd>
        </dl>
      </div>
    </section>
  );
}

/** All pieces on one true-size SVG sheet, 110 cm wide (plotter roll), with a test square. */
function downloadSheet(d: Draft) {
  const g = pageGeometry(114, 10000, 2);
  const byCode = new Map(d.pieces.map((p) => [p.code, p]));
  const sheet = nestSheets(d.pieces, g, 2)[0];
  let h = squareBox(g)[3];
  const body = sheet.items
    .map((it) => {
      const p = byCode.get(it.code)!;
      h = Math.max(h, bounds(p.outline.map(placeMap(it.place)))[3]);
      return `<g transform="${placeTransform(it.place)}">${shapesSvg(shapesFor(p, d.size))}</g>`;
    })
    .join("");
  const [sx, sy] = squareBox(g);
  const svg = svgDocument(114, h + 2, body + testSquareSvg(sx, sy));
  downloadText(`${d.design}_${d.size}_all_pieces_1to1.svg`, svg, "image/svg+xml");
}
