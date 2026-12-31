import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { loadMeta } from "../engine/charts";
import type { ChartSize, DesignChoice, EngineMeta } from "../engine/types";
import { currentProject, useProjects } from "../model/projects";
import { useStudio, type View } from "./store";
import { useDraft } from "./draft";
import { PatternView } from "../pattern/PatternView";
import { MeasurementForm } from "./MeasurementForm";
import { PrintView } from "../output/print/PrintView";
import { ProjectorView } from "../output/projector/ProjectorView";
import { StatusFlags } from "./StatusFlags";
import { useHydrated } from "./hydrated";

const VIEWS: View[] = ["board", "palette", "design", "pattern", "measure", "print", "project"];
// The board (Konva) and the palette tool load on first use, outside the first-load budget.
const BoardView = lazy(() => import("../board/BoardView"));
const PaletteView = lazy(() => import("../palette/PaletteView"));
const DesignView = lazy(() => import("../design/DesignView"));
const PATTERN_VIEWS = new Set<View>(["pattern", "measure", "print", "project"]);

export function App() {
  const { t } = useTranslation();
  const [meta, setMeta] = useState<EngineMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { view, setView, design, setDesign, size, setSize, wearers } = useStudio();
  useEffect(() => {
    loadMeta().then(setMeta, (e: Error) => setError(e.message));
  }, []);
  const project = useProjects(currentProject);
  const projectInput = useMemo(
    () => (project ? { spec: project.spec, equipment: project.equipment, fabricWidths: project.fabricWidths } : null),
    [project],
  );
  const ds = useDraft(meta, design, size, wearers, projectInput);
  const hydrated = useHydrated(useStudio);

  if (error) return <p className="err">{t("app.loadError", { message: error })}</p>;
  if (!meta || !hydrated) return <p className="status">{t("app.loading")}</p>;

  const sizeValue = size.kind === "chart" ? `chart:${size.size}` : `wearer:${size.wearerId}`;
  return (
    <div className="app">
      <header className="top">
        <h1>{t("app.title")}</h1>
        <span className="tagline">{t("app.tagline")}</span>
        <nav>
          {VIEWS.map((v) => (
            <button
              key={v}
              className={v === view ? "tab on" : "tab"}
              onClick={() => setView(v)}
              data-testid={`nav-${v}`}
            >
              {t(`nav.${v}`)}
            </button>
          ))}
        </nav>
      </header>
      {PATTERN_VIEWS.has(view) && (
        <section className="pick row">
          <label>
            {t("design.label")}{" "}
            <select value={design} onChange={(e) => setDesign(e.target.value as DesignChoice)} data-testid="design">
              <option value="project">{t("design.projectOption", { title: project?.spec?.title ?? "—" })}</option>
              {meta.designs.map((d) => (
                <option key={d.id} value={d.id}>
                  {t("design.option", { id: d.id, title: d.title, countries: d.countries.join(" + ") })}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("size.label")}{" "}
            <select
              value={sizeValue}
              data-testid="size"
              onChange={(e) => {
                const [kind, v] = e.target.value.split(":");
                setSize(kind === "chart" ? { kind: "chart", size: v as ChartSize } : { kind: "wearer", wearerId: v });
              }}
            >
              {meta.sizes.map((s) => (
                <option key={s} value={`chart:${s}`}>
                  {t("size.chart", { size: s })}
                </option>
              ))}
              {wearers.map((w) => (
                <option key={w.id} value={`wearer:${w.id}`}>
                  {t("size.wearer", { label: w.label })}
                </option>
              ))}
            </select>
          </label>
          {!wearers.length && <span className="hint">{t("size.noWearer")}</span>}
        </section>
      )}
      {PATTERN_VIEWS.has(view) && <StatusFlags meta={meta} ds={ds} />}
      <main>
        <Suspense fallback={<p className="status">{t("board.loading")}</p>}>
          {view === "board" && <BoardView />}
          {view === "palette" && <PaletteView />}
          {view === "design" && <DesignView meta={meta} />}
        </Suspense>
        {view === "pattern" && <PatternView ds={ds} />}
        {view === "measure" && <MeasurementForm meta={meta} />}
        {view === "print" && <PrintView ds={ds} />}
        {view === "project" && <ProjectorView ds={ds} />}
      </main>
    </div>
  );
}
