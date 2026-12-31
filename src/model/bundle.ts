// Project file (.zip) export and import. The .zip is also a complete atelier design folder:
//   brief.md                       the design brief (src/model/brief.ts)
//   brief/inspiration/NN-kind.ext  the board images
//   brief/regions/*.png            crops of motif regions (when the browser can draw them)
//   project.json                   the whole project (schema 2; schema 1 files still import) and the wearer, for a lossless import
// Unzip it into designs/<slug>/ of a design repository and `python -m dressgen.brief check <slug>` reads it.
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { Wearer } from "./measurements";
import type { ImageStore } from "./images";
import { cropPath, exportBrief, imagePaths, MIME, parseBrief, projectFromBrief, regionSection } from "./brief";
import { migrateProject, newId, validateProject, type Project, type Region } from "./project";

export const FORMAT = "atelier-studio-project";

export interface ProjectFile {
  format: typeof FORMAT;
  schema: number;
  project: Project;
  wearer: Wearer | null;
  /** Path of each image in the .zip, by image id. */
  images: Record<string, string>;
}

/** Draws the part of an image inside a region as a PNG (browser), or null where it cannot. */
export type CropFn = (blob: Blob, r: Region) => Promise<Uint8Array | null>;

export async function exportBundle(
  p: Project,
  wearer: Wearer | null,
  store: ImageStore,
  opt: { date: string; crop?: CropFn },
): Promise<Uint8Array> {
  const files: Record<string, Uint8Array> = {};
  const paths = imagePaths(p);
  const crops = new Set<string>();
  for (const it of p.items) {
    if (!it.image) continue;
    const blob = await store.get(it.image.id);
    if (!blob) throw new Error(`image missing: ${it.image.name}`);
    const path = paths.get(it.image.id)!;
    files[path] = new Uint8Array(await blob.arrayBuffer());
    for (const r of it.regions)
      if (regionSection(r.elementType) === "Motifs" && opt.crop) {
        const png = await opt.crop(blob, r);
        if (png) {
          files[cropPath(path, r)] = png;
          crops.add(r.id);
        }
      }
  }
  files["brief.md"] = strToU8(exportBrief(p, wearer, { date: opt.date, crops }));
  const pf: ProjectFile = { format: FORMAT, schema: p.schema, project: p, wearer, images: Object.fromEntries(paths) };
  files["project.json"] = strToU8(JSON.stringify(pf, null, 1));
  return zipSync(files, { level: 6, mtime: new Date(`${opt.date}T12:00:00Z`) });
}

/** The project read from a file, or the problems found (i18n codes); nothing is added when there are problems. */
export type Imported = { ok: true; project: Project; wearer: Wearer | null } | { ok: false; problems: string[] };
const fail = (...problems: string[]): Imported => ({ ok: false, problems });

/** Files of a .zip, with a single top folder removed (a zipped designs/<slug>/ folder). */
function zipFiles(bytes: Uint8Array): Record<string, Uint8Array> {
  const raw = unzipSync(bytes);
  const names = Object.keys(raw).filter((n) => !n.endsWith("/"));
  const top = names[0]?.split("/")[0];
  const nested = top && names.every((n) => n.startsWith(top + "/")) && !names.includes("brief.md");
  return Object.fromEntries(names.map((n) => [nested ? n.slice(top!.length + 1) : n, raw[n]]));
}

const mimeOf = (path: string): string => MIME[path.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";

/**
 * Read a .zip (project file or design folder) or a brief.md. Images go into the store before the project is
 * returned. A project whose id or image ids are already in use gets new ones (`taken`).
 */
export async function importBundle(
  name: string,
  bytes: Uint8Array,
  store: ImageStore,
  taken: { projects: Set<string>; images: Set<string> },
  opt: { date: string; size: (b: Blob) => Promise<{ width: number; height: number }> },
): Promise<Imported> {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isZip) {
    if (!/\.(md|markdown|txt)$/i.test(name)) return fail("import.unknown");
    const b = projectFromBrief(parseBrief(strFromU8(bytes)), () => false, opt.date);
    return { ok: true, project: b.project, wearer: briefWearer(b.wearer) };
  }
  let files: Record<string, Uint8Array>;
  try {
    files = zipFiles(bytes);
  } catch {
    return fail("import.badZip");
  }
  if (files["project.json"]) {
    let pf: ProjectFile;
    try {
      pf = JSON.parse(strFromU8(files["project.json"])) as ProjectFile;
    } catch {
      return fail("import.badJson");
    }
    if (pf.format !== FORMAT) return fail("import.notProject");
    const problems = validateProject(pf.project);
    for (const it of pf.project?.items ?? [])
      if (it.image && !files[pf.images?.[it.image.id] ?? ""]) problems.push(`import.missingImage:${it.image.name}`);
    if (problems.length) return fail(...problems);
    const p = migrateProject(structuredClone(pf.project));
    if (taken.projects.has(p.id)) p.id = newId();
    for (const it of p.items) {
      if (!it.image) continue;
      const data = files[pf.images[it.image.id]];
      if (taken.images.has(it.image.id)) it.image = { ...it.image, id: newId() };
      await store.put(it.image.id, new Blob([data as BlobPart], { type: it.image.mime }));
    }
    return { ok: true, project: p, wearer: pf.wearer };
  }
  if (!files["brief.md"]) return fail("import.noBrief");
  const b = projectFromBrief(parseBrief(strFromU8(files["brief.md"])), (f) => !!files[f], opt.date);
  for (const it of b.project.items) {
    const path = b.files.get(it.id);
    if (!path) continue;
    const blob = new Blob([files[path] as BlobPart], { type: mimeOf(path) });
    const { width, height } = await opt.size(blob);
    const id = newId();
    await store.put(id, blob);
    it.image = { id, mime: blob.type, width, height, name: path.split("/").pop()! };
    it.h = Math.round((it.w * height) / Math.max(1, width));
  }
  return { ok: true, project: b.project, wearer: briefWearer(b.wearer) };
}

function briefWearer(w: { label: string; values: Wearer["values"] } | null): Wearer | null {
  return w ? { id: newId(), label: w.label, values: w.values, history: [] } : null;
}
