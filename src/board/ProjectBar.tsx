// Project choice, title, freedom, wearer, export and import (.zip and brief.md), delete.
import { useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { useStudio } from "../app/store";
import { onSaveChange, savePending } from "../app/storage";
import { currentProject, imagesSettled, useProjects } from "../model/projects";
import { FREEDOMS, slugify, type Freedom, type Project } from "../model/project";
import { images, imageSize } from "../model/images";
import { exportBundle, importBundle } from "../model/bundle";
import { exportBrief } from "../model/brief";
import { today } from "../model/measurements";
import { cropRegion } from "./pixels";

function download(name: string, data: Uint8Array | string, type: string) {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function ProjectBar() {
  const { t } = useTranslation();
  const s = useProjects();
  const p = currentProject(s);
  const wearers = useStudio((x) => x.wearers);
  const importWearer = useStudio((x) => x.importWearer);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const saving = useSyncExternalStore(onSaveChange, () => savePending() > 0);
  const wearer = (q: Project) => wearers.find((w) => w.id === q.wearerId) ?? null;

  const problemText = (code: string) => {
    const [k, v] = code.split(":");
    return t(k, { field: v, name: v });
  };

  async function exportZip(q: Project) {
    try {
      const zip = await exportBundle(q, wearer(q), images, { date: today(), crop: cropRegion });
      const file = `${slugify(q.title)}.zip`;
      download(file, zip, "application/zip");
      setMsg({ ok: true, text: t("project.exported", { file }) });
    } catch (e) {
      setMsg({ ok: false, text: t("project.importFailed", { problems: (e as Error).message }) });
    }
  }

  async function importFile(f: File) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    await imagesSettled();
    const taken = { projects: new Set(s.projects.map((x) => x.id)), images: new Set(await images.ids()) };
    const r = await importBundle(f.name, bytes, images, taken, { date: today(), size: imageSize });
    if (!r.ok) {
      setMsg({ ok: false, text: t("project.importFailed", { problems: r.problems.map(problemText).join("; ") }) });
      return;
    }
    const proj = { ...r.project };
    if (r.wearer) proj.wearerId = importWearer(r.wearer);
    else if (proj.wearerId && !wearers.some((w) => w.id === proj.wearerId)) proj.wearerId = null;
    s.insert(proj);
    setMsg({
      ok: true,
      text: t("project.imported", {
        title: proj.title,
        items: proj.items.length,
        regions: proj.items.reduce((n, it) => n + it.regions.length, 0),
        colours: proj.palette.length,
      }),
    });
  }

  return (
    <section className="panel projectbar" data-testid="project-bar">
      <div className="row">
        <label>
          {t("project.label")}{" "}
          <select
            value={p?.id ?? ""}
            onChange={(e) => s.select(e.target.value)}
            data-testid="project-select"
            disabled={!s.projects.length}
          >
            {s.projects.map((q) => (
              <option key={q.id} value={q.id}>
                {q.title}
              </option>
            ))}
          </select>
        </label>
        <button onClick={() => s.create(t("project.defaultTitle"))} data-testid="new-project">
          {t("project.new")}
        </button>
        <label className="filebtn">
          {t("project.import")}
          <input
            type="file"
            accept=".zip,.md,application/zip,text/markdown"
            data-testid="import-file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void importFile(f);
            }}
          />
        </label>
      </div>
      {p ? (
        <div className="row">
          <label>
            {t("project.title")}{" "}
            <input value={p.title} onChange={(e) => s.update({ title: e.target.value })} data-testid="project-title" />
          </label>
          <label>
            {t("project.freedom")}{" "}
            <select
              value={p.freedom}
              onChange={(e) => s.update({ freedom: e.target.value as Freedom })}
              data-testid="project-freedom"
            >
              {FREEDOMS.map((f) => (
                <option key={f} value={f}>
                  {t(`freedom.${f}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("project.wearer")}{" "}
            <select
              value={p.wearerId ?? ""}
              onChange={(e) => s.update({ wearerId: e.target.value || null })}
              data-testid="project-wearer"
            >
              <option value="">{t("project.noWearer")}</option>
              {wearers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => void exportZip(p)} data-testid="export-zip">
            {t("project.exportZip")}
          </button>
          <button
            onClick={() => download("brief.md", exportBrief(p, wearer(p), { date: today() }), "text/markdown")}
            data-testid="export-brief"
          >
            {t("project.exportBrief")}
          </button>
          {confirming ? (
            <>
              <button
                className="danger"
                onClick={() => void s.remove(p.id).then(() => setConfirming(false))}
                data-testid="confirm-delete"
              >
                {t("project.confirmDelete", { title: p.title })}
              </button>
              <button onClick={() => setConfirming(false)}>{t("project.cancel")}</button>
            </>
          ) : (
            <button onClick={() => setConfirming(true)} data-testid="delete-project">
              {t("project.delete")}
            </button>
          )}
        </div>
      ) : (
        <p className="hint">{t("project.none")}</p>
      )}
      {msg ? (
        <p className={msg.ok ? "ok" : "err"} data-testid="project-message">
          {msg.text}
        </p>
      ) : (
        <p className="hint">{t("project.stored")}</p>
      )}
      <p className="hint" data-testid="save-state" data-state={saving ? "saving" : "saved"}>
        {t(saving ? "project.saving" : "project.saved")}
      </p>
    </section>
  );
}
