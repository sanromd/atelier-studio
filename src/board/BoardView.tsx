// Inspiration board (plan section 10.2): photos, sketches, and swatches by drag and drop or file choice, text
// items, a note per item, and the list of other brief lines. Konva draws the board; the marker opens per image.
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Group, Image as KImage, Layer, Line, Rect, Stage, Text, Transformer } from "react-konva";
import type Konva from "konva";
import { currentProject, useProjects } from "../model/projects";
import { images, imageSize } from "../model/images";
import { IMAGE_KINDS, newId, newItem, type BoardItem, type ItemKind, type Tag } from "../model/project";
import { MIME, SECTIONS } from "../model/brief";
import { ProjectBar } from "./ProjectBar";
import { MarkerView } from "./MarkerView";
import { useBlobImage } from "./useBlobImage";
import { useHydrated } from "../app/hydrated";

const ACCEPT = Object.values(MIME);
const HEIGHT = 640;
const KIND_COLOUR: Record<ItemKind, string> = {
  photo: "#5b3a29",
  sketch: "#2f4fa3",
  swatch: "#2f7a3a",
  text: "#8a6d1d",
};

function useWidth(ref: React.RefObject<HTMLDivElement | null>): number {
  const [w, setW] = useState(800);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

function ItemNode(props: {
  it: BoardItem;
  selected: boolean;
  onSelect(): void;
  onChange(patch: Partial<BoardItem>): void;
  register(id: string, n: Konva.Group | null): void;
}) {
  const { it, onSelect, onChange, register } = props;
  const img = useBlobImage(it.image?.id);
  const { t } = useTranslation();
  return (
    <Group
      x={it.x}
      y={it.y}
      draggable
      ref={(n) => {
        register(it.id, n);
      }}
      onMouseDown={onSelect}
      onTap={onSelect}
      onDragEnd={(e) => onChange({ x: Math.round(e.target.x()), y: Math.round(e.target.y()) })}
      onTransformEnd={(e) => {
        const n = e.target;
        const w = Math.max(40, Math.round(it.w * n.scaleX()));
        const h = Math.max(30, Math.round(it.h * n.scaleY()));
        n.scaleX(1);
        n.scaleY(1);
        onChange({ x: Math.round(n.x()), y: Math.round(n.y()), w, h });
      }}
      name={`item-${it.id}`}
    >
      {it.kind === "text" ? (
        <>
          <Rect width={it.w} height={it.h} fill="#fffbe6" stroke="#d8c88a" cornerRadius={4} />
          <Text
            x={8}
            y={8}
            width={it.w - 16}
            height={it.h - 16}
            text={it.text || t("board.newText")}
            fontSize={14}
            fill={it.text ? "#1d1d1d" : "#8a8173"}
            ellipsis
          />
        </>
      ) : (
        <>
          <Rect width={it.w} height={it.h} fill="#ece7dc" />
          {img && <KImage image={img} width={it.w} height={it.h} />}
          {it.regions.map((r) => (
            <Line
              key={r.id}
              points={r.points.flatMap(([x, y]) => [x * it.w, y * it.h])}
              closed
              stroke="#ffcf33"
              strokeWidth={1.5}
              listening={false}
            />
          ))}
        </>
      )}
      <Rect x={0} y={-18} width={64} height={16} fill={KIND_COLOUR[it.kind]} cornerRadius={3} />
      <Text x={4} y={-16} text={t(`kind.${it.kind}`)} fontSize={11} fill="#fff" />
    </Group>
  );
}

function BriefLines() {
  const { t } = useTranslation();
  const s = useProjects();
  const p = currentProject(s)!;
  const [section, setSection] = useState("Occasion");
  const [text, setText] = useState("");
  const sections = SECTIONS.filter((x) => x !== "Freedom" && x !== "Wearer");
  return (
    <div data-testid="brief-lines">
      <h3>{t("board.briefLines")}</h3>
      <p className="hint">{t("board.briefHint")}</p>
      {p.briefLines.map((l) => (
        <div key={l.id} className="briefline">
          <span className="hint">{l.section}</span>
          <select
            value={l.tag.startsWith("proposal") ? "proposal" : l.tag}
            onChange={(e) => s.updateBriefLine(l.id, { tag: e.target.value })}
          >
            {!["client", "proposal"].includes(l.tag) && <option value={l.tag}>[{l.tag}]</option>}
            <option value="client">{t("board.tagClient")}</option>
            <option value="proposal">{t("board.tagProposal")}</option>
          </select>
          <input
            value={l.key ? `${l.key}: ${l.value}` : l.value}
            onChange={(e) => {
              const v = e.target.value;
              const c = v.indexOf(":");
              s.updateBriefLine(
                l.id,
                c < 0
                  ? { key: "", value: v }
                  : { key: v.slice(0, c).trim().toLowerCase(), value: v.slice(c + 1).trim() },
              );
            }}
          />
          <button onClick={() => s.removeBriefLine(l.id)}>{t("board.remove")}</button>
        </div>
      ))}
      <div className="row">
        <select value={section} onChange={(e) => setSection(e.target.value)} data-testid="briefline-section">
          {sections.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input
          value={text}
          placeholder="event: school parade, June"
          onChange={(e) => setText(e.target.value)}
          data-testid="briefline-text"
        />
        <button
          disabled={!text.trim()}
          data-testid="briefline-add"
          onClick={() => {
            const c = text.indexOf(":");
            const [key, value] =
              c < 0 ? ["", text.trim()] : [text.slice(0, c).trim().toLowerCase(), text.slice(c + 1).trim()];
            s.addBriefLine({ id: newId(), section, tag: "client" as Tag, key, value });
            setText("");
          }}
        >
          {t("board.addLine")}
        </button>
      </div>
    </div>
  );
}

export default function BoardView() {
  const { t } = useTranslation();
  const s = useProjects();
  const p = currentProject(s);
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<Konva.Stage>(null);
  const tr = useRef<Konva.Transformer>(null);
  const nodes = useRef(new Map<string, Konva.Group>());
  const width = useWidth(wrap);
  const [sel, setSel] = useState<string | null>(null);
  const [marking, setMarking] = useState<string | null>(null);
  const [dropKind, setDropKind] = useState<ItemKind>("photo");
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const selected = p?.items.find((it) => it.id === sel) ?? null;
  const hydrated = useHydrated(useProjects);

  useEffect(() => {
    const n = sel ? nodes.current.get(sel) : undefined;
    tr.current?.nodes(n ? [n] : []);
    tr.current?.getLayer()?.batchDraw();
  }, [sel, p?.items]);

  if (!hydrated) return <p className="status">{t("board.loading")}</p>;
  if (!p)
    return (
      <div className="board">
        <ProjectBar />
      </div>
    );

  const marked = marking ? p.items.find((it) => it.id === marking) : undefined;
  if (marked?.image)
    return (
      <div className="board">
        <ProjectBar />
        <MarkerView item={marked} onDone={() => setMarking(null)} />
      </div>
    );

  async function addFiles(files: File[], at?: { x: number; y: number }) {
    let k = 0;
    const base = at ?? { x: (40 - view.x) / view.k, y: (40 - view.y) / view.k };
    for (const f of files) {
      if (!ACCEPT.includes(f.type)) continue;
      const id = newId();
      await images.put(id, f);
      const { width: w, height: h } = await imageSize(f);
      s.addItem(
        newItem(dropKind, Math.round(base.x + k * 30), Math.round(base.y + k * 30), {
          id,
          mime: f.type,
          width: w,
          height: h,
          name: f.name,
        }),
      );
      k++;
    }
  }

  const items = p.items;
  return (
    <div className="board">
      <ProjectBar />
      <div className="board-layout">
        <div className="board-main">
          <div className="row toolbar">
            <label>
              {t("board.dropAs")}{" "}
              <select
                value={dropKind}
                onChange={(e) => setDropKind(e.target.value as ItemKind)}
                data-testid="board-drop-kind"
              >
                {IMAGE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`kind.${k}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="filebtn">
              {t("board.addImages")}
              <input
                type="file"
                multiple
                accept={ACCEPT.join(",")}
                data-testid="board-add-images"
                onChange={(e) => {
                  const fs = [...(e.target.files ?? [])];
                  e.target.value = "";
                  void addFiles(fs);
                }}
              />
            </label>
            <button
              data-testid="board-add-text"
              onClick={() => {
                const it = newItem("text", Math.round((60 - view.x) / view.k), Math.round((60 - view.y) / view.k));
                s.addItem(it);
                setSel(it.id);
              }}
            >
              {t("board.addText")}
            </button>
            <button disabled={!selected?.image} onClick={() => setMarking(sel)} data-testid="board-mark">
              {t("board.mark")}
            </button>
            <button
              disabled={!selected}
              onClick={() => {
                if (sel) void s.removeItem(sel);
                setSel(null);
              }}
              data-testid="board-delete"
            >
              {t("board.delete")}
            </button>
            <button onClick={() => setView({ x: 0, y: 0, k: 1 })}>{t("board.resetView")}</button>
          </div>
          <div
            ref={wrap}
            className="stagewrap"
            data-testid="board-stage"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const st = stage.current;
              if (!st) return;
              st.setPointersPositions(e.nativeEvent);
              const pos = st.getRelativePointerPosition() ?? { x: 40, y: 40 };
              void addFiles([...e.dataTransfer.files], pos);
            }}
          >
            <Stage
              ref={stage}
              width={width}
              height={HEIGHT}
              x={view.x}
              y={view.y}
              scaleX={view.k}
              scaleY={view.k}
              draggable
              onDragEnd={(e) => {
                if (e.target === stage.current) setView({ ...view, x: e.target.x(), y: e.target.y() });
              }}
              onWheel={(e) => {
                e.evt.preventDefault();
                const st = stage.current!;
                const ptr = st.getPointerPosition()!;
                const k = Math.min(4, Math.max(0.2, view.k * (e.evt.deltaY < 0 ? 1.1 : 1 / 1.1)));
                const wx = (ptr.x - view.x) / view.k;
                const wy = (ptr.y - view.y) / view.k;
                setView({ k, x: ptr.x - wx * k, y: ptr.y - wy * k });
              }}
              onMouseDown={(e) => {
                if (e.target === stage.current) setSel(null);
              }}
            >
              <Layer>
                {items.map((it) => (
                  <ItemNode
                    key={it.id}
                    it={it}
                    selected={it.id === sel}
                    onSelect={() => setSel(it.id)}
                    onChange={(patch) => s.updateItem(it.id, patch)}
                    register={(id, n) => {
                      if (n) nodes.current.set(id, n);
                      else nodes.current.delete(id);
                    }}
                  />
                ))}
                <Transformer
                  ref={tr}
                  rotateEnabled={false}
                  keepRatio={selected?.kind !== "text"}
                  enabledAnchors={["top-left", "top-right", "bottom-left", "bottom-right"]}
                />
              </Layer>
            </Stage>
          </div>
          <p className="hint">{t("board.hint")}</p>
          {/* Items as a list, for keyboard users and the end-to-end tests. */}
          <ol className="itemlist" data-testid="board-items">
            {items.map((it, i) => (
              <li key={it.id}>
                <button
                  className={it.id === sel ? "linkish on" : "linkish"}
                  onClick={() => setSel(it.id)}
                  data-testid={`board-item-${i}`}
                >
                  {t(`kind.${it.kind}`)}: {it.image?.name ?? it.text ?? ""}
                </button>{" "}
                {it.image && <span className="hint">{t("board.regionCount", { count: it.regions.length })}</span>}
              </li>
            ))}
          </ol>
        </div>
        <aside className="board-side">
          {selected ? (
            <div data-testid="item-panel">
              <h3>{t("board.item")}</h3>
              {selected.kind !== "text" && (
                <label className="stack">
                  {t("board.kind")}
                  <select
                    value={selected.kind}
                    onChange={(e) => s.updateItem(selected.id, { kind: e.target.value as ItemKind })}
                    data-testid="item-kind"
                  >
                    {IMAGE_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t(`kind.${k}`)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {selected.kind === "text" && (
                <label className="stack">
                  {t("board.text")}
                  <textarea
                    rows={4}
                    value={selected.text}
                    onChange={(e) => s.updateItem(selected.id, { text: e.target.value })}
                    data-testid="item-text"
                  />
                </label>
              )}
              <label className="stack">
                {t("board.note")}
                <textarea
                  rows={3}
                  value={selected.note}
                  onChange={(e) => s.updateItem(selected.id, { note: e.target.value })}
                  data-testid="item-note"
                />
              </label>
              {selected.image && (
                <p>
                  {t("board.regionCount", { count: selected.regions.length })}{" "}
                  <button onClick={() => setMarking(selected.id)}>{t("board.mark")}</button>
                </p>
              )}
            </div>
          ) : (
            <p className="hint">{t("board.nothingSelected")}</p>
          )}
          <BriefLines />
        </aside>
      </div>
    </div>
  );
}
