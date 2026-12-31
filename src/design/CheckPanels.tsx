// Seam checks, tolerance stack-up, assembly checks, and the assembly steps with figures (plan sections 5.4, 6,
// and 8.2). Used by the Pattern view and the Design view. No check is hidden.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { Draft } from "../engine/types";
import { garmentLabel } from "./spec";
import { stepFigure } from "./figure";
import { StepFigure } from "./StepFigure";

function CheckList({ rows, testId }: { rows: { ok: boolean; text: string }[]; testId?: string }) {
  return (
    <ul className="checks" data-testid={testId}>
      {rows.map((c, i) => (
        <li key={i} className={c.ok ? "ok" : "fail"}>
          {c.text}
        </li>
      ))}
    </ul>
  );
}

export function SeamChecks({ d }: { d: Draft }) {
  const { t } = useTranslation();
  return (
    <section className="panel">
      <h2>{t("checks.seam")}</h2>
      <CheckList rows={d.seamChecks} testId="seam-checks" />
      <h2>{t("checks.tolerance")}</h2>
      <p className="hint">{t("checks.toleranceHint")}</p>
      <table data-testid="tolerances">
        <thead>
          <tr>
            <th>{t("checks.garmentCol")}</th>
            <th>{t("checks.measureCol")}</th>
            <th>{t("checks.basisCol")}</th>
            <th>{t("checks.marginCol")}</th>
            <th>{t("checks.stackCol")}</th>
            <th>{t("checks.resultCol")}</th>
          </tr>
        </thead>
        <tbody>
          {d.tolerances.map((r, i) => (
            <tr key={i} className={r.ok ? "ok" : "fail"} title={r.text}>
              <td>{garmentLabel(d.spec, r.garment)}</td>
              <td>{t(`checks.measure.${r.measure}`, { defaultValue: r.measure })}</td>
              <td>{t(`checks.basis.${r.basis}`)}</td>
              <td className="num">{r.margin.toFixed(1)}</td>
              <td className="num">{(r.basis === "rss" ? r.rss : r.worst).toFixed(2)}</td>
              <td>{r.ok ? t("checks.ok") : t("checks.fail")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function Assembly({ d, seamNames }: { d: Draft; seamNames: Record<string, string> }) {
  const { t } = useTranslation();
  const pieces = useMemo(() => new Map(d.pieces.map((p) => [p.code, p])), [d.pieces]);
  // the figures depend only on the draft: draw them once per draft, not on every render
  const figures = useMemo(() => new Map(d.assembly.map((s) => [s.id, stepFigure(s, pieces)])), [d.assembly, pieces]);
  const groups: { key: string; title: string; steps: Draft["assembly"] }[] = [];
  let seenGarment = false;
  for (const s of d.assembly) {
    const title =
      s.garment === null ? (seenGarment ? t("assembly.after") : t("assembly.before")) : garmentLabel(d.spec, s.garment);
    if (s.garment !== null) seenGarment = true;
    const key = `${s.garment ?? (seenGarment ? "after" : "before")}`;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.steps.push(s);
    else groups.push({ key, title, steps: [s] });
  }
  return (
    <section className="panel">
      <h2>{t("assembly.title", { design: d.design })}</h2>
      <p className="hint">{t("assembly.legend")}</p>
      <CheckList rows={d.assemblyChecks} testId="assembly-checks" />
      {groups.map((g) => (
        <details key={g.key} open={groups.length <= 3}>
          <summary>{g.title}</summary>
          <ol className="steps">
            {g.steps.map((s) => {
              const fig = figures.get(s.id) ?? null;
              return (
                <li key={s.id} value={s.n} data-testid={`step-${s.id}`}>
                  <p>{s.text}</p>
                  {s.seam && <p className="hint">{t("assembly.seam", { seam: seamNames[s.seam] ?? s.seam })}</p>}
                  {fig ? (
                    <StepFigure fig={fig} label={t("assembly.figure", { n: s.n })} />
                  ) : (
                    s.figure && <p className="hint">{t("assembly.noFigure")}</p>
                  )}
                </li>
              );
            })}
          </ol>
        </details>
      ))}
    </section>
  );
}
