// brief.md export and import (plan section 4.6): the atelier's design brief (engine/templates/brief.md,
// engine/dressgen/brief.py). Every confirmed item is a [client] line; every value the user has not confirmed is a
// [proposal] line. Board images go to brief/inspiration/, motif region crops to brief/regions/.
import type { MeasureValue, Wearer } from "./measurements";
import {
  newId,
  newItem,
  newProject,
  type BoardItem,
  type BriefLine,
  type ElementType,
  type Freedom,
  FREEDOMS,
  type Project,
  type Region,
  type Swatch,
  type Tag,
} from "./project";
import { nearestThread, normHex } from "../palette/colour";

/** Template sections, in order (dressgen/brief.py SECTIONS). */
export const SECTIONS = [
  "Freedom",
  "Wearer",
  "Occasion",
  "Traditions",
  "Inspiration",
  "Palette",
  "Garments",
  "Motifs",
  "Sketches",
  "Placements",
  "Must keep",
  "Must avoid",
  "Fabrics and fibres",
  "Flags",
  "Open questions",
  "Change log",
];

/** The section that takes a region's line. */
export function regionSection(t: ElementType): "Garments" | "Motifs" | "Palette" {
  return t === "motif" ? "Motifs" : t === "colour" ? "Palette" : "Garments";
}

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
export const MIME: Record<string, string> = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));
MIME.jpeg = "image/jpeg";
export const extOf = (mime: string): string => EXT[mime] ?? "bin";

/** Path of each board image in the exported folder, by image id: brief/inspiration/01-photo.jpg, ... */
export function imagePaths(p: Project): Map<string, string> {
  const out = new Map<string, string>();
  let n = 0;
  for (const it of p.items)
    if (it.image)
      out.set(it.image.id, `brief/inspiration/${String(++n).padStart(2, "0")}-${it.kind}.${extOf(it.image.mime)}`);
  return out;
}

/** Path of a motif region's crop: brief/regions/01-photo-r2.png. */
export function cropPath(imagePath: string, r: Region): string {
  const stem = imagePath
    .split("/")
    .pop()!
    .replace(/\.[^.]+$/, "");
  return `brief/regions/${stem}-r${r.n}.png`;
}

/** One line per item: newlines and runs of spaces become one space. */
const one = (s: string): string => s.replace(/\s+/g, " ").trim();
const tagOf = (status: "confirmed" | "proposed" | "suggested" | Tag): Tag =>
  status === "confirmed" || status === "client" ? "client" : "proposal";
const line = (tag: string, key: string, value: string): string => `- [${tag}] ${key}: ${one(value)}`.trimEnd();
const fmt = (v: number): string => String(Math.round(v * 10) / 10);

export interface ExportOptions {
  /** Date written in the header comment (YYYY-MM-DD). */
  date: string;
  /** Crops written for motif regions, by region id. */
  crops?: Set<string>;
}

function wearerLines(w: Wearer | null): string[] {
  if (!w) return [];
  const out = [line("client", "label", w.label)];
  const h = w.values.height;
  if (h) out.push(line(tagOf(h.status), "height_cm", fmt(h.value)));
  const rest = Object.entries(w.values).filter(([k]) => k !== "height") as [string, MeasureValue][];
  for (const status of ["confirmed", "suggested"] as const) {
    const vs = rest.filter(([, v]) => v.status === status);
    if (vs.length)
      out.push(
        line(
          status === "confirmed" ? "client" : "proposal",
          "measurements_cm",
          vs.map(([k, v]) => `${k} ${fmt(v.value)}`).join(", "),
        ),
      );
  }
  return out;
}

function regionLine(r: Region, path: string, crops: Set<string>): string {
  const from = `from ${path.replace(/^brief\//, "")} region ${r.n}`;
  const tag = tagOf(r.status);
  if (r.elementType === "colour")
    return line(
      tag,
      "colour",
      [`region ${r.n} of ${path.replace(/^brief\//, "")}`, r.colour ?? "", r.note].filter(Boolean).join(", "),
    );
  if (r.elementType === "motif") {
    const parts = [
      `${path
        .split("/")
        .pop()!
        .replace(/\.[^.]+$/, "")}-r${r.n}`,
    ];
    if (crops.has(r.id)) parts.push(cropPath(path, r));
    if (r.widthMm) parts.push(`width_mm ${fmt(r.widthMm)}`);
    if (r.note) parts.push(r.note);
    parts.push(from);
    return line(tag, "motif", parts.join(", "));
  }
  return line(tag, r.elementType, [r.note, from].filter(Boolean).join(", "));
}

function swatchLine(s: Swatch): string {
  const parts = [s.name || s.hex, s.hex];
  if (s.role) parts.push(s.role);
  if (s.status === "proposed") {
    const { thread } = nearestThread(s.hex);
    parts.push(
      `nearest thread DMC ${thread.dmc} (${thread.name.replace(/_/g, " ")}; recalled number, check on a physical card)`,
    );
  }
  return line(tagOf(s.status), "colour", parts.join(", "));
}

/** brief.md text for a project. */
export function exportBrief(p: Project, wearer: Wearer | null, opt: ExportOptions): string {
  const paths = imagePaths(p);
  const crops = opt.crops ?? new Set<string>();
  const by: Record<string, string[]> = Object.fromEntries(SECTIONS.map((s) => [s, []]));
  const add = (s: string, l: string) => (by[s] ??= []).push(l);
  add("Freedom", line("client", "level", p.freedom));
  wearerLines(wearer).forEach((l) => add("Wearer", l));
  for (const it of p.items) {
    const note = it.note ? `, note: ${it.note}` : "";
    if (it.kind === "text")
      add("Inspiration", line(it.tag, "note", it.text + (it.note ? `, comment: ${it.note}` : "")));
    else if (it.image) {
      const path = paths.get(it.image.id)!;
      if (it.kind === "photo") add("Inspiration", line(it.tag, "image", `${path}, photo${note}`));
      if (it.kind === "sketch") add("Sketches", line(it.tag, "sketch", `${path}${note}`));
      if (it.kind === "swatch") add("Palette", line(it.tag, "swatch", `${path}${note}`));
    }
  }
  for (const s of p.palette) add("Palette", swatchLine(s));
  for (const it of p.items)
    if (it.image)
      for (const r of it.regions) add(regionSection(r.elementType), regionLine(r, paths.get(it.image.id)!, crops));
  for (const l of p.briefLines) add(l.section, l.key ? line(l.tag, l.key, l.value) : `- [${l.tag}] ${one(l.value)}`);

  const out = [
    `# Design brief: ${one(p.title)}`,
    "",
    `<!-- Exported from atelier-studio on ${opt.date}. project.json holds the board, the regions, and the palette: import the .zip into atelier-studio to edit them. Check this brief with \`python -m dressgen.brief check <slug>\`. -->`,
  ];
  const order = [...SECTIONS, ...Object.keys(by).filter((s) => !SECTIONS.includes(s))];
  for (const s of order) out.push("", `## ${s}`, ...by[s]);
  return out.join("\n") + "\n";
}

// ------------------------------------------------------------------ import
export interface BriefItem {
  section: string;
  tag: string;
  key: string;
  value: string;
  line: number;
}
export interface ParsedBrief {
  title: string;
  items: BriefItem[];
}

const TAG_RE = /^-\s*\[([^\]]+)\]\s*(.*)$/;
const HEX_RE = /#[0-9a-fA-F]{6}\b/;

/** Parse brief.md as dressgen.brief.parse does (comments removed; one item per "- " line under a section). */
export function parseBrief(text: string): ParsedBrief {
  const clean = text.replace(/<!--[\s\S]*?-->/g, (m) => "\n".repeat((m.match(/\n/g) ?? []).length));
  let title = "";
  let section = "";
  const items: BriefItem[] = [];
  clean.split(/\r?\n/).forEach((raw, i) => {
    const l = raw.trim();
    if (l.startsWith("# ") && !title) title = l.slice(2).replace("Design brief:", "").trim();
    else if (l.startsWith("## ")) section = l.slice(3).trim();
    else if (l.startsWith("- ") && section) {
      const m = TAG_RE.exec(l);
      const [tag, body] = m ? [m[1].trim(), m[2].trim()] : ["untagged", l.slice(2).trim()];
      const c = body.indexOf(":");
      const [key, value] = c < 0 ? ["", body] : [body.slice(0, c).trim().toLowerCase(), body.slice(c + 1).trim()];
      items.push({ section, tag, key, value, line: i + 1 });
    }
  });
  return { title, items };
}

/** First brief/... file named in a value (dressgen.brief._file_in). */
export const fileIn = (value: string): string | null => /(brief\/[^\s,;]+\.[A-Za-z0-9]{2,5})/.exec(value)?.[1] ?? null;
const noteIn = (value: string): string => /(?:^|,\s*)note:\s*(.*)$/.exec(value)?.[1] ?? "";

export interface BriefImport {
  project: Project;
  /** Wearer values from the brief; null when the brief has none. */
  wearer: { label: string; values: Record<string, MeasureValue> } | null;
  /** Board image files to load, by board item id (paths inside the folder). */
  files: Map<string, string>;
}

/**
 * A project from a brief. Lines the board holds (images, notes, palette colours, wearer) become board items,
 * swatches, and wearer values; every other line is kept as written. `has(path)` tells whether a file is in the
 * folder; an image line whose file is missing is kept as a line.
 */
export function projectFromBrief(b: ParsedBrief, has: (path: string) => boolean, date: string): BriefImport {
  const p = newProject(b.title || "Imported brief");
  const files = new Map<string, string>();
  const values: Record<string, MeasureValue> = {};
  let label = "";
  let hasWearer = false;
  let col = 0;
  const place = (it: BoardItem) => {
    it.x = 40 + (col % 4) * 280;
    it.y = 40 + Math.floor(col / 4) * 300;
    col++;
    return it;
  };
  const keep = (i: BriefItem) =>
    p.briefLines.push({ id: newId(), section: i.section, tag: i.tag, key: i.key, value: i.value });
  const tag = (t: string): Tag => (t.startsWith("proposal") ? "proposal" : "client");
  const measured = (v: number, t: string): MeasureValue => ({
    value: v,
    source: tag(t) === "client" ? "tape" : "estimate",
    status: tag(t) === "client" ? "confirmed" : "suggested",
    date,
  });
  for (const i of b.items) {
    const f = fileIn(i.value);
    if (
      i.section === "Freedom" &&
      i.key === "level" &&
      FREEDOMS.includes(i.value.split(/\s/)[0].toLowerCase() as Freedom)
    ) {
      p.freedom = i.value.split(/\s/)[0].toLowerCase() as Freedom;
    } else if (i.section === "Wearer" && i.key === "label") {
      label = i.value;
      hasWearer = true;
    } else if (i.section === "Wearer" && i.key === "height_cm" && /^[0-9.]+$/.test(i.value)) {
      values.height = measured(Number(i.value), i.tag);
      hasWearer = true;
    } else if (i.section === "Wearer" && i.key === "measurements_cm" && /^([a-z_]+ [0-9.]+(, )?)+$/.test(i.value)) {
      for (const part of i.value.split(",")) {
        const [k, v] = part.trim().split(/\s+/);
        values[k] = measured(Number(v), i.tag);
      }
      hasWearer = true;
    } else if (
      i.section === "Inspiration" &&
      i.key === "image" &&
      f &&
      has(f) &&
      /^brief\/\S+, photo(,|$)/.test(i.value)
    ) {
      const it = place(newItem("photo", 0, 0));
      it.tag = tag(i.tag);
      it.note = noteIn(i.value);
      files.set(it.id, f);
      p.items.push(it);
    } else if (i.section === "Inspiration" && i.key === "note") {
      const it = place(newItem("text", 0, 0));
      const [text, comment = ""] = i.value.split(/, comment: /);
      it.tag = tag(i.tag);
      it.text = text;
      it.note = comment;
      p.items.push(it);
    } else if ((i.section === "Sketches" && i.key === "sketch") || (i.section === "Palette" && i.key === "swatch")) {
      if (f && has(f) && i.value.startsWith(f)) {
        const it = place(newItem(i.section === "Sketches" ? "sketch" : "swatch", 0, 0));
        it.tag = tag(i.tag);
        it.note = noteIn(i.value);
        files.set(it.id, f);
        p.items.push(it);
      } else keep(i);
    } else if (
      i.section === "Palette" &&
      i.key === "colour" &&
      HEX_RE.test(i.value) &&
      !/^region \d+ of /.test(i.value)
    ) {
      const hex = normHex(HEX_RE.exec(i.value)![0])!;
      const [before, after] = i.value.split(HEX_RE);
      const role = after.replace(/^,\s*/, "").replace(/,?\s*nearest thread DMC .*$/, "");
      p.palette.push({
        id: newId(),
        name: before.replace(/,\s*$/, "").trim(),
        hex,
        role: role.trim(),
        source: "brief",
        status: tag(i.tag) === "client" ? "confirmed" : "proposed",
      });
    } else keep(i);
  }
  // Keep the image numbering of an exported folder (01-photo, 02-sketch, ...): images in file order, notes after.
  const imgs = p.items.filter((it) => files.has(it.id)).sort((a, c) => (files.get(a.id)! < files.get(c.id)! ? -1 : 1));
  p.items = [...imgs, ...p.items.filter((it) => !files.has(it.id))];
  col = 0;
  p.items.forEach(place);
  return { project: p, wearer: hasWearer ? { label: label || "Wearer", values } : null, files };
}

export type { BriefLine };
