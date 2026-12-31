// Design view (plan section 10.3): the project's own design from the component library. Pick a component per
// slot, set its parameters within their ranges, and see the front flat, the checks, the seam checks, and the
// tolerance stack-up redraw after each change. The engine drafts in the worker; edits wait 400 ms before a draft.
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ProjectBar } from "../board/ProjectBar";
import { useHydrated } from "../app/hydrated";
import { useDraft } from "../app/draft";
import { useStudio } from "../app/store";
import { loadComponents, loadExampleSpec } from "../engine/charts";
import type { ApiComponents, ApiParam, DesignId, EngineMeta, Spec, SpecGarment } from "../engine/types";
import { tt } from "../i18n";
import { currentProject, useProjects } from "../model/projects";
import { FlatSvg } from "./FlatSvg";
import { SeamChecks } from "./CheckPanels";
import { blankSpec, choices, clampParam, paramValue, problems, setComponent, setFabric, setParam } from "./spec";

const EXAMPLES: DesignId[] = ["D1", "D2", "D3", "D4"];

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export default function DesignView({ meta }: { meta: EngineMeta }) {
  const { t } = useTranslation();
  const hydrated = useHydrated(useProjects);
  const s = useProjects();
  const p = currentProject(s);
  const [cat, setCat] = useState<ApiComponents | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    loadComponents().then(setCat, (e: Error) => setError(e.message));
  }, []);
  if (!hydrated || (!cat && !error)) return <p className="status">{t("board.loading")}</p>;
  if (error || !cat) return <p className="err">{t("app.loadError", { message: error })}</p>;
  if (!p)
    return (
      <div className="design">
        <ProjectBar />
        <p className="hint">{t("designer.noProject")}</p>
      </div>
    );
  return (
    <div className="design">
      <ProjectBar />
      {p.spec ? <Editor meta={meta} cat={cat} spec={p.spec} /> : <Start />}
    </div>
  );
}

function Start() {
  const { t } = useTranslation();
  const setSpec = useProjects((s) => s.setSpec);
  const title = useProjects((s) => currentProject(s)?.title ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const fromExample = (d: DesignId) =>
    loadExampleSpec(d).then(setSpec, (e: Error) => setMsg(t("app.loadError", { message: e.message })));
  return (
    <section className="panel">
      <h2>{t("designer.start")}</h2>
      <p className="hint">{t("designer.startHint")}</p>
      <div className="row">
        <button data-testid="start-blank" onClick={() => setSpec(blankSpec("P1", title, t("designer.defaultFabric")))}>
          {t("designer.blankDress")}
        </button>
        {EXAMPLES.map((d) => (
          <button key={d} data-testid={`start-${d}`} onClick={() => void fromExample(d)}>
            {t("designer.fromExample", { id: d })}
          </button>
        ))}
      </div>
      {msg && <p className="err">{msg}</p>}
    </section>
  );
}

function Editor({ meta, cat, spec }: { meta: EngineMeta; cat: ApiComponents; spec: Spec }) {
  const { t } = useTranslation();
  const setSpec = useProjects((s) => s.setSpec);
  const project = useProjects(currentProject)!;
  const update = useProjects((s) => s.update);
  const { size, wearers, setDesign } = useStudio();
  // the pattern, print, and projector views show the design being edited, not an example
  useEffect(() => {
    setDesign("project");
  }, [setDesign]);
  const [code, setCode] = useState(spec.garments[0]?.code ?? "");
  const g = spec.garments.find((x) => x.code === code) ?? spec.garments[0];
  const issues = useMemo(() => problems(spec, cat), [spec, cat]);
  const input = useMemo(
    () => ({ spec, equipment: project.equipment, fabricWidths: project.fabricWidths }),
    [spec, project.equipment, project.fabricWidths],
  );
  const later = useDebounced(input, 400);
  // a spec with problems is not sent: the engine would answer with the same problems
  const ds = useDraft(meta, "project", size, wearers, issues.length ? null : later);
  const d = ds.draft;
  const equipment = project.equipment ?? Object.fromEntries(meta.equipment.map((e) => [e.key, e.default]));

  return (
    <div className="designer">
      <section className="panel">
        <div className="row">
          <h2>{t("designer.title")}</h2>
          <label>
            {t("designer.titleField")}{" "}
            <input
              value={spec.title}
              data-testid="spec-title"
              onChange={(e) => setSpec({ ...spec, title: e.target.value })}
            />
          </label>
          <button data-testid="spec-reset" onClick={() => setSpec(null)}>
            {t("designer.startAgain")}
          </button>
        </div>
        <div className="row tabs">
          {spec.garments.map((x) => (
            <button
              key={x.code}
              className={x.code === g?.code ? "tab on" : "tab"}
              onClick={() => setCode(x.code)}
              data-testid={`garment-${x.code}`}
            >
              {x.code} {tt({ code: `kind.${x.kind}`, values: {} })}
            </button>
          ))}
        </div>
        {g && <GarmentEditor cat={cat} spec={spec} g={g} onChange={setSpec} />}
        {issues.length > 0 && (
          <ul className="warn" data-testid="spec-problems">
            {issues.map((x, i) => (
              <li key={i}>{tt(x)}</li>
            ))}
          </ul>
        )}
      </section>
      <section className="panel flatpanel">
        <h2>{t("designer.flat")}</h2>
        <p className="hint">{t("designer.flatHint", { size: d?.size ?? "…" })}</p>
        {ds.busy && <p className="status">{t("engine.drafting")}</p>}
        {ds.error && ds.error !== "noSpec" && !ds.error.startsWith("missing:") && (
          <p className="flag err">{t("engine.error", { message: ds.error })}</p>
        )}
        {d && <FlatSvg flat={d.flat} palette={project.palette} />}
        {d && (
          <ul className="checks" data-testid="design-checks">
            {d.checks.map((c, i) => (
              <li key={i} className={c.ok ? "ok" : "fail"}>
                {c.text}
              </li>
            ))}
          </ul>
        )}
      </section>
      {d && <SeamChecks d={d} />}
      <section className="panel">
        <h2>{t("designer.equipment")}</h2>
        <p className="hint">{t("designer.equipmentHint")}</p>
        <div className="row">
          {meta.equipment.map((e) => (
            <label key={e.key}>
              <input
                type="checkbox"
                checked={!!equipment[e.key]}
                data-testid={`equip-${e.key}`}
                onChange={(ev) => update({ equipment: { ...equipment, [e.key]: ev.target.checked } })}
              />{" "}
              {e.label}
            </label>
          ))}
        </div>
        <h2>{t("designer.fabricWidths")}</h2>
        <p className="hint">{t("designer.fabricWidthsHint")}</p>
        <table>
          <tbody>
            {(d?.fabrics ?? []).map((f) => (
              <tr key={f.fabric}>
                <td>{f.fabric}</td>
                <td>
                  <input
                    type="number"
                    min={50}
                    max={330}
                    step={1}
                    value={project.fabricWidths[f.fabric] ?? ""}
                    placeholder={t("designer.widthGuess", { w: f.width_cm })}
                    onChange={(ev) => {
                      const w = { ...project.fabricWidths };
                      const v = Number(ev.target.value);
                      if (ev.target.value === "" || !(v > 0)) delete w[f.fabric];
                      else w[f.fabric] = v;
                      update({ fabricWidths: w });
                    }}
                  />{" "}
                  {t("designer.cm")}
                </td>
                <td className="num">{t("designer.buy", { m: f.buy_m })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function GarmentEditor({
  cat,
  spec,
  g,
  onChange,
}: {
  cat: ApiComponents;
  spec: Spec;
  g: SpecGarment;
  onChange: (s: Spec) => void;
}) {
  const { t } = useTranslation();
  const kind = cat.kinds.find((k) => k.key === g.kind);
  if (!kind) return null;
  return (
    <div className="garment">
      <label>
        {t("designer.fabric")}{" "}
        <input
          value={g.fabric}
          data-testid={`fabric-${g.code}`}
          onChange={(e) => onChange(setFabric(spec, g.code, e.target.value))}
        />
      </label>
      {kind.slots.map((slot) => {
        const c = g.components.find((x) => x.slot === slot.key);
        const list = choices(cat, g.kind, slot.key);
        const comp = list.find((x) => x.type === c?.type);
        return (
          <fieldset key={slot.key} className="slot">
            <legend>{tt(slot.label)}</legend>
            <select
              value={c?.type ?? ""}
              data-testid={`slot-${g.code}-${slot.key}`}
              onChange={(e) => onChange(setComponent(spec, g.code, slot.key, e.target.value))}
            >
              {(!slot.required || !c) && <option value="">{t("designer.noComponent")}</option>}
              {list.map((x) => (
                <option key={x.type} value={x.type}>
                  {tt(x.label)}
                  {x.source === "inferred" ? ` (${t("designer.inferred")})` : ""}
                </option>
              ))}
            </select>
            {comp?.params.map((p) => (
              <Param
                key={p.key}
                p={p}
                value={paramValue(c, p)}
                testId={`param-${g.code}-${slot.key}-${p.key}`}
                onChange={(v) => onChange(setParam(spec, g.code, slot.key, p.key, v))}
              />
            ))}
          </fieldset>
        );
      })}
      <p className="hint">{t("designer.inferredHint")}</p>
    </div>
  );
}

function Param({
  p,
  value,
  testId,
  onChange,
}: {
  p: ApiParam;
  value: number | string | boolean;
  testId: string;
  onChange: (v: number | string | boolean) => void;
}) {
  const { t } = useTranslation();
  const label = tt(p.label);
  if (p.choices)
    return (
      <label className="param">
        {label}{" "}
        <select value={String(value)} data-testid={testId} onChange={(e) => onChange(e.target.value)}>
          {p.choices.map((c) => (
            <option key={c.key} value={c.key}>
              {tt(c.label)}
            </option>
          ))}
        </select>
      </label>
    );
  if (p.unit === "bool")
    return (
      <label className="param">
        <input type="checkbox" checked={!!value} data-testid={testId} onChange={(e) => onChange(e.target.checked)} />{" "}
        {label}
      </label>
    );
  const n = Number(value);
  return (
    <label className="param">
      {label}{" "}
      <input
        type="range"
        min={p.min}
        max={p.max}
        step={p.step ?? 0.1}
        value={n}
        onChange={(e) => onChange(clampParam(p, Number(e.target.value)))}
      />
      <input
        type="number"
        min={p.min}
        max={p.max}
        step={p.step ?? 0.1}
        value={n}
        data-testid={testId}
        onChange={(e) => e.target.value !== "" && onChange(clampParam(p, Number(e.target.value)))}
      />{" "}
      {t(`designer.unit.${p.unit}`, { defaultValue: "" })}
    </label>
  );
}
