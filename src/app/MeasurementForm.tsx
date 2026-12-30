import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { EngineMeta } from "../engine/types";
import {
  type MeasureFlag,
  type MeasureValue,
  DESIGN_INPUTS,
  SIZE_STEPS,
  checkMeasurements,
  suggestForHeight,
  today,
  valuesOf,
} from "../model/measurements";
import { useStudio } from "./store";
import { tx } from "../i18n";
import { MeasureFigure } from "./MeasureFigure";

export function MeasurementForm({ meta }: { meta: EngineMeta }) {
  const { t } = useTranslation();
  const { wearers, addWearer, renameWearer, removeWearer, setValues, saveSnapshot, setSize, setView, size } =
    useStudio();
  const [selId, setSelId] = useState<string | null>(size.kind === "wearer" ? size.wearerId : (wearers[0]?.id ?? null));
  const [height, setHeight] = useState<number>(110);
  const [focus, setFocus] = useState<string>("height");
  const w = wearers.find((x) => x.id === selId) ?? wearers[0];
  const label = (k: string) => meta.measurements.find((f) => f.key === k)?.label ?? k;
  const required = meta.measurements.filter((f) => f.required).map((f) => f.key);
  const flags = useMemo(
    () => (w ? checkMeasurements(valuesOf(w), required, w.history[w.history.length - 1]) : []),
    [w, required],
  );

  const add = () => setSelId(addWearer(t("measure.newWearerLabel", { n: wearers.length + 1 })));
  if (!w)
    return (
      <section className="panel">
        <h2>{t("measure.title")}</h2>
        <p>{t("measure.none")}</p>
        <button className="primary" onClick={add} data-testid="add-wearer">
          {t("measure.addWearer")}
        </button>
        <p className="hint">{t("measure.storageNote")}</p>
      </section>
    );

  const set = (k: string, v: MeasureValue | null) => {
    const values = { ...w.values };
    if (v) values[k] = v;
    else delete values[k];
    setValues(w.id, values);
  };
  const fill = () => {
    const sug = suggestForHeight(meta, height);
    const values = { ...w.values };
    for (const [k, v] of Object.entries(sug)) if (values[k]?.status !== "confirmed") values[k] = v;
    setValues(w.id, values);
  };
  const toConfirm = meta.measurements.filter(
    (f) => !DESIGN_INPUTS.has(f.key) && w.values[f.key]?.status !== "confirmed",
  ).length;
  const last = w.history[w.history.length - 1];
  const focusField = meta.measurements.find((f) => f.key === focus) ?? meta.measurements[0];

  return (
    <section className="panel measure">
      <h2>{t("measure.title")}</h2>
      <p className="hint">{t("measure.intro")}</p>
      <div className="row">
        <label>
          {t("measure.wearers")}{" "}
          <select value={w.id} onChange={(e) => setSelId(e.target.value)} data-testid="wearer">
            {wearers.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
        <label title={t("measure.labelHint")}>
          {t("measure.rename")} <input value={w.label} onChange={(e) => renameWearer(w.id, e.target.value)} />
        </label>
        <button onClick={add} data-testid="add-wearer">
          {t("measure.addWearer")}
        </button>
        <button
          onClick={() => {
            if (window.confirm(t("measure.removeConfirm", { label: w.label }))) {
              removeWearer(w.id);
              setSelId(null);
            }
          }}
        >
          {t("measure.remove")}
        </button>
      </div>
      <div className="row">
        <span>{t("measure.startFrom")}</span>
        {SIZE_STEPS.map((h) => (
          <label key={h} className="chip">
            <input type="radio" name="step" checked={height === h} onChange={() => setHeight(h)} /> {h}
          </label>
        ))}
        <label>
          {t("measure.otherHeight")}{" "}
          <input
            type="number"
            step="1"
            min="90"
            max="175"
            className="short"
            value={height}
            onChange={(e) => setHeight(+e.target.value)}
          />
        </label>
        <button onClick={fill} data-testid="fill-suggestions">
          {t("measure.fillSuggestions")}
        </button>
        <span className="hint">{t("measure.fillHint")}</span>
      </div>
      <div className="split">
        <table className="mtable">
          <thead>
            <tr>
              <th>{t("measure.field")}</th>
              <th>{t("measure.value")}</th>
              <th>{t("measure.source")}</th>
              <th>{t("measure.status")}</th>
            </tr>
          </thead>
          <tbody>
            {meta.measurements.map((f) => {
              const v = w.values[f.key];
              const suggested = v?.status === "suggested";
              return (
                <tr key={f.key} className={focus === f.key ? "focus" : undefined}>
                  <td>
                    {f.label}{" "}
                    <span className="hint">
                      {f.required
                        ? t("measure.required")
                        : DESIGN_INPUTS.has(f.key)
                          ? t("measure.designInput")
                          : t("measure.optional")}
                    </span>
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      className={suggested ? "suggested short" : "short"}
                      value={v ? v.value : ""}
                      onFocus={() => setFocus(f.key)}
                      data-testid={`m-${f.key}`}
                      onChange={(e) => {
                        const x = parseFloat(e.target.value);
                        set(
                          f.key,
                          Number.isFinite(x) ? { value: x, source: "tape", status: "confirmed", date: today() } : null,
                        );
                      }}
                    />
                  </td>
                  <td className="hint">{v ? t(`measure.src.${v.source}`) : ""}</td>
                  <td>
                    {v &&
                      (suggested ? (
                        <button
                          onClick={() => set(f.key, { ...v, status: "confirmed", date: today() })}
                          data-testid={`confirm-${f.key}`}
                        >
                          {t("measure.confirm")}
                        </button>
                      ) : (
                        <span className="ok">{t("measure.confirmed")}</span>
                      ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <figure className="how">
          <MeasureFigure field={focusField.key} label={t("measure.figureAlt", { label: focusField.label })} />
          <figcaption>
            <b>{focusField.label}:</b> {focusField.how}
          </figcaption>
        </figure>
      </div>
      <ul className="warn" data-testid="measure-flags">
        {flags.map((fl, i) => (
          <li key={i}>{flagText(fl, tx, label)}</li>
        ))}
      </ul>
      <p>{toConfirm ? t("measure.toConfirm", { count: toConfirm }) : t("measure.allConfirmed")}</p>
      <div className="row">
        <button onClick={() => saveSnapshot(w.id)}>{t("measure.save")}</button>
        <span className="hint">{last ? t("measure.lastSaved", { date: last.date }) : t("measure.neverSaved")}</span>
        <button
          className="primary"
          data-testid="use-wearer"
          onClick={() => {
            setSize({ kind: "wearer", wearerId: w.id });
            setView("pattern");
          }}
        >
          {t("measure.useForPattern")}
        </button>
      </div>
      <p className="hint">{t("measure.storageNote")}</p>
    </section>
  );
}

function flagText(
  f: MeasureFlag,
  t: (k: string, o?: Record<string, unknown>) => string,
  label: (k: string) => string,
): string {
  switch (f.code) {
    case "measure.missing":
      return t("measure.flags.missing", { key: label(f.key) });
    case "measure.outOfRange":
      return t("measure.flags.outOfRange", { key: label(f.key), value: f.value, lo: f.lo, hi: f.hi });
    case "measure.bigChange":
      return t("measure.flags.bigChange", { key: label(f.key), value: f.value, last: f.last, date: f.date });
    case "measure.waistOverChest":
      return t("measure.flags.waistOverChest");
    case "measure.hipUnderWaist":
      return t("measure.flags.hipUnderWaist");
    case "measure.backWaistUnusual":
      return t("measure.flags.backWaistUnusual");
  }
}
