// Palette tool (plan section 11): presets, a colour wheel with OKLCH harmonies, colours sampled from a board
// image, a contrast check, nearest thread colours, and a simulated colour-vision-deficiency view.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { HexColorPicker } from "react-colorful";
import { currentProject, useProjects } from "../model/projects";
import { images } from "../model/images";
import { newId, type Swatch } from "../model/project";
import { ProjectBar } from "../board/ProjectBar";
import { loadPixels, pixelList } from "../board/pixels";
import {
  contrastPairs,
  harmony,
  HARMONIES,
  MIN_DELTA_L,
  nearestThread,
  normHex,
  oklch,
  fromOklch,
  sampleColours,
  simulate,
  VISIONS,
  type Harmony,
  type Vision,
} from "./colour";
import { PRESETS } from "./presets";
import { useHydrated } from "../app/hydrated";

function Chip({ hex, vision, size = 28 }: { hex: string; vision: Vision; size?: number }) {
  return <span className="chip" style={{ background: simulate(hex, vision), width: size, height: size }} title={hex} />;
}

/** Hue ring at the base colour's lightness and chroma, with a dot per harmony colour. */
function Wheel({ base, cols, vision }: { base: string; cols: string[]; vision: Vision }) {
  const b = oklch(base);
  const R = 70;
  const segs = Array.from({ length: 72 }, (_, i) => i * 5);
  const at = (h: number, r: number) => [
    90 + r * Math.cos(((h - 90) * Math.PI) / 180),
    90 + r * Math.sin(((h - 90) * Math.PI) / 180),
  ];
  return (
    <svg width={180} height={180} viewBox="0 0 180 180" role="img" data-testid="palette-wheel">
      {segs.map((h) => {
        const [x1, y1] = at(h, R);
        const [x2, y2] = at(h + 5.5, R);
        return (
          <path
            key={h}
            d={`M ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2}`}
            stroke={simulate(fromOklch(Math.max(0.55, b.l), Math.max(0.1, b.c), h), vision)}
            strokeWidth={18}
            fill="none"
          />
        );
      })}
      {cols.map((c, i) => {
        const [x, y] = at(oklch(c).h, R);
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={9}
            fill={simulate(c, vision)}
            stroke="#1d1d1d"
            strokeWidth={i === 0 ? 3 : 1.5}
          />
        );
      })}
    </svg>
  );
}

export default function PaletteView() {
  const { t } = useTranslation();
  const s = useProjects();
  const p = currentProject(s);
  const [vision, setVision] = useState<Vision>("normal");
  const [hexIn, setHexIn] = useState("");
  const [preset, setPreset] = useState(PRESETS[0].id);
  const [base, setBase] = useState("#a4161a");
  const [rule, setRule] = useState<Harmony>("triadic");
  const [from, setFrom] = useState("");
  const [k, setK] = useState(5);
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated(useProjects);

  if (!hydrated) return <p className="status">{t("board.loading")}</p>;
  if (!p)
    return (
      <div className="palette">
        <ProjectBar />
      </div>
    );
  const pics = p.items.filter((it) => it.image);
  const src = pics.find((it) => it.id === from) ?? pics[0];
  const harmonyCols = harmony(base, rule);
  const add = (list: Omit<Swatch, "id">[]) => {
    const have = new Set(p.palette.map((x) => x.hex));
    s.addSwatches(list.filter((x) => !have.has(x.hex)).map((x) => ({ ...x, id: newId() })));
  };
  const shown = p.palette.map((x) => simulate(x.hex, vision));
  const pairs = contrastPairs(shown);

  async function sample() {
    if (!src?.image) return;
    setBusy(true);
    try {
      const blob = await images.get(src.image.id);
      if (!blob) return;
      const got = sampleColours(pixelList(await loadPixels(blob, 160)), k);
      add(
        got.map((g) => ({
          name: t("palette.sampledName", { pct: Math.round(g.share * 100), name: src.image!.name }),
          hex: g.hex,
          role: "",
          source: "sampled",
          status: "proposed",
        })),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="palette">
      <ProjectBar />
      <div className="palette-layout">
        <section className="panel">
          <h2>{t("palette.title")}</h2>
          <label>
            {t("palette.vision")}{" "}
            <select value={vision} onChange={(e) => setVision(e.target.value as Vision)} data-testid="palette-vision">
              {VISIONS.map((v) => (
                <option key={v} value={v}>
                  {t(`palette.v_${v}`)}
                </option>
              ))}
            </select>
          </label>
          {vision !== "normal" && <p className="hint">{t("palette.visionHint")}</p>}
          {!p.palette.length && <p className="hint">{t("palette.empty")}</p>}
          <table className="swatches" data-testid="palette-swatches">
            <thead>
              <tr>
                <th />
                <th>{t("palette.name")}</th>
                <th>{t("palette.hex")}</th>
                <th>{t("palette.role")}</th>
                <th>{t("palette.thread")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {p.palette.map((x, i) => {
                const nt = nearestThread(x.hex);
                return (
                  <tr key={x.id} data-testid={`swatch-${i}`}>
                    <td>
                      <Chip hex={x.hex} vision={vision} />
                    </td>
                    <td>
                      <input value={x.name} onChange={(e) => s.updateSwatch(x.id, { name: e.target.value })} />
                    </td>
                    <td>
                      <input
                        className="hexin"
                        defaultValue={x.hex}
                        key={x.hex}
                        onBlur={(e) => {
                          const h = normHex(e.target.value);
                          if (h) s.updateSwatch(x.id, { hex: h });
                          else e.target.value = x.hex;
                        }}
                      />
                    </td>
                    <td>
                      <input value={x.role} onChange={(e) => s.updateSwatch(x.id, { role: e.target.value })} />
                    </td>
                    <td className="hint">
                      {t("palette.threadValue", {
                        dmc: nt.thread.dmc,
                        name: nt.thread.name.replace(/_/g, " "),
                        de: nt.deltaE.toFixed(1),
                      })}
                    </td>
                    <td className="nowrap">
                      <span className={x.status === "confirmed" ? "ok" : "warn"}>
                        {t(x.status === "confirmed" ? "palette.confirmed" : "palette.proposed")}
                      </span>{" "}
                      <button
                        onClick={() =>
                          s.updateSwatch(x.id, { status: x.status === "confirmed" ? "proposed" : "confirmed" })
                        }
                        data-testid={`swatch-status-${i}`}
                      >
                        {t(x.status === "confirmed" ? "palette.unconfirm" : "palette.confirm")}
                      </button>{" "}
                      <button onClick={() => s.removeSwatch(x.id)}>{t("palette.remove")}</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="warn" data-testid="thread-warning">
            {t("palette.threadWarning")}
          </p>
          <div className="row">
            <input
              value={hexIn}
              placeholder={t("palette.hexPlaceholder")}
              onChange={(e) => setHexIn(e.target.value)}
              data-testid="palette-hex"
            />
            <button
              data-testid="palette-add-hex"
              disabled={!normHex(hexIn)}
              onClick={() => {
                const h = normHex(hexIn)!;
                add([{ name: h, hex: h, role: "", source: "user", status: "confirmed" }]);
                setHexIn("");
              }}
            >
              {t("palette.addHex")}
            </button>
            {hexIn && !normHex(hexIn) && <span className="hint">{t("palette.badHex")}</span>}
          </div>
          <h3>{t("palette.contrast")}</h3>
          <p className="hint">{t("palette.contrastHint", { min: MIN_DELTA_L })}</p>
          {p.palette.length < 2 ? (
            <p className="hint">{t("palette.needTwo")}</p>
          ) : (
            <table className="contrast" data-testid="palette-contrast">
              <thead>
                <tr>
                  <th>{t("palette.pair")}</th>
                  <th>{t("palette.deltaL")}</th>
                  <th>{t("palette.wcag")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pairs.map((q) => (
                  <tr key={`${q.a}-${q.b}`} className={q.low ? "low" : ""}>
                    <td className="nowrap">
                      <Chip hex={p.palette[q.a].hex} vision={vision} size={18} /> {p.palette[q.a].name} /{" "}
                      <Chip hex={p.palette[q.b].hex} vision={vision} size={18} /> {p.palette[q.b].name}
                    </td>
                    <td>{q.deltaL.toFixed(2)}</td>
                    <td>{q.wcag.toFixed(1)} : 1</td>
                    <td className={q.low ? "warn" : "ok"}>{t(q.low ? "palette.low" : "palette.fine")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="panel">
          <h3>{t("palette.presets")}</h3>
          <div className="row">
            <select value={preset} onChange={(e) => setPreset(e.target.value)} data-testid="palette-preset">
              {PRESETS.map((x) => (
                <option key={x.id} value={x.id}>
                  {t(x.label.key, x.label.values ?? {})}
                </option>
              ))}
            </select>
            <button
              data-testid="palette-add-preset"
              onClick={() =>
                add(
                  PRESETS.find((x) => x.id === preset)!.colours.map((c) => ({
                    name: c.name,
                    hex: c.hex,
                    role: "",
                    source: "preset",
                    status: "proposed",
                  })),
                )
              }
            >
              {t("palette.addPreset")}
            </button>
          </div>
          <div className="row">
            {PRESETS.find((x) => x.id === preset)!.colours.map((c) => (
              <Chip key={c.hex} hex={c.hex} vision={vision} size={22} />
            ))}
          </div>
          <h3>{t("palette.wheel")}</h3>
          <div className="row wheelrow">
            <div>
              <div className="hint">{t("palette.base")}</div>
              <HexColorPicker color={base} onChange={setBase} />
              <input
                className="hexin"
                value={base}
                onChange={(e) => normHex(e.target.value) && setBase(normHex(e.target.value)!)}
                data-testid="palette-base"
              />
            </div>
            <div>
              <label>
                {t("palette.harmony")}{" "}
                <select value={rule} onChange={(e) => setRule(e.target.value as Harmony)} data-testid="palette-harmony">
                  {HARMONIES.map((h) => (
                    <option key={h} value={h}>
                      {t(`palette.h_${h}`)}
                    </option>
                  ))}
                </select>
              </label>
              <Wheel base={base} cols={harmonyCols} vision={vision} />
              <div className="row">
                {harmonyCols.map((c, i) => (
                  <Chip key={`${c}-${i}`} hex={c} vision={vision} size={22} />
                ))}
              </div>
              <button
                data-testid="palette-add-harmony"
                onClick={() =>
                  add(harmonyCols.map((c) => ({ name: c, hex: c, role: "", source: "wheel", status: "proposed" })))
                }
              >
                {t("palette.addHarmony")}
              </button>
            </div>
          </div>
          <p className="hint">{t("palette.harmonyHint")}</p>
          <h3>{t("palette.sample")}</h3>
          {pics.length ? (
            <div className="row">
              <label>
                {t("palette.sampleFrom")}{" "}
                <select
                  value={src?.id ?? ""}
                  onChange={(e) => setFrom(e.target.value)}
                  data-testid="palette-sample-from"
                >
                  {pics.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.image!.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("palette.sampleK")}{" "}
                <input
                  type="number"
                  min={2}
                  max={8}
                  value={k}
                  onChange={(e) => setK(Math.min(8, Math.max(2, Number(e.target.value) || 5)))}
                  data-testid="palette-sample-k"
                />
              </label>
              <button disabled={busy} onClick={() => void sample()} data-testid="palette-sample">
                {t("palette.sampleRun")}
              </button>
            </div>
          ) : (
            <p className="hint">{t("palette.sampleNone")}</p>
          )}
        </section>
      </div>
    </div>
  );
}
