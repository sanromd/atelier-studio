// Milestone 1b acceptance (plan section 10.2): a board with 5 images, 8 regions, and a 5-colour palette saves,
// reloads, exports, and imports with no loss; the exported brief.md passes the engine's strict brief check.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { createJSONStorage } from "zustand/middleware";
import { createProjectStore } from "../../src/model/projects";
import { memoryImageStore } from "../../src/model/images";
import { exportBundle, importBundle, type ProjectFile } from "../../src/model/bundle";
import { exportBrief, parseBrief, projectFromBrief } from "../../src/model/brief";
import { migrateProject, validateProject, type Project } from "../../src/model/project";
import { acceptanceProject, WEARER } from "./fixture-project";
import { ROOT } from "./helpers";

const DATE = "2026-12-30";
const size = async () => ({ width: 8, height: 6 });

function memoryStorage() {
  const m = new Map<string, string>();
  return createJSONStorage(() => ({
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }));
}

describe("project model, schema 2", () => {
  it("saves and reloads with no loss", async () => {
    const storage = memoryStorage();
    const images = memoryImageStore();
    const p = await acceptanceProject(images);
    expect(p.items.filter((it) => it.image)).toHaveLength(5);
    expect(p.items.flatMap((it) => it.regions)).toHaveLength(8);
    expect(p.palette).toHaveLength(5);
    expect(validateProject(p)).toEqual([]);
    const a = createProjectStore(storage as never, images);
    a.getState().insert(p);
    const b = createProjectStore(storage as never, images);
    await b.persist.rehydrate();
    expect(b.getState().projects).toEqual([p]);
    expect(b.getState().currentId).toBe(p.id);
  });

  it("edits stamp the modified time and removing an item removes its image", async () => {
    const images = memoryImageStore();
    const s = createProjectStore(memoryStorage() as never, images);
    s.getState().insert(await acceptanceProject(images));
    const before = s.getState().projects[0].modified;
    await new Promise((r) => setTimeout(r, 5));
    const first = s.getState().projects[0].items[0];
    await s.getState().removeItem(first.id);
    expect(s.getState().projects[0].modified > before).toBe(true);
    expect(await images.ids()).not.toContain(first.image!.id);
  });

  it("exports and imports a .zip with no loss", async () => {
    const images = memoryImageStore();
    const p = await acceptanceProject(images);
    const zip = await exportBundle(p, WEARER, images, { date: DATE });
    const files = unzipSync(zip);
    expect(Object.keys(files).sort()).toEqual([
      "brief.md",
      "brief/inspiration/01-photo.png",
      "brief/inspiration/02-photo.png",
      "brief/inspiration/03-sketch.png",
      "brief/inspiration/04-swatch.png",
      "brief/inspiration/05-photo.png",
      "project.json",
    ]);
    const pf = JSON.parse(strFromU8(files["project.json"])) as ProjectFile;
    expect(pf.schema).toBe(2);

    const fresh = memoryImageStore();
    const got = await importBundle(
      "parade.zip",
      zip,
      fresh,
      { projects: new Set(), images: new Set() },
      { date: DATE, size },
    );
    expect(got.ok).toBe(true);
    if (!got.ok) return;
    expect(got.project).toEqual(p);
    expect(got.wearer).toEqual(WEARER);
    for (const it of p.items.filter((x) => x.image)) {
      const a = new Uint8Array(await (await images.get(it.image!.id))!.arrayBuffer());
      const b = new Uint8Array(await (await fresh.get(it.image!.id))!.arrayBuffer());
      expect(b).toEqual(a);
    }
    // the same file again: new project and image ids, same content
    const taken = { projects: new Set([p.id]), images: new Set(await fresh.ids()) };
    const again = await importBundle("parade.zip", zip, fresh, taken, { date: DATE, size });
    expect(again.ok && again.project.id !== p.id).toBe(true);
    if (again.ok) expect(again.project.items.map((it) => it.regions)).toEqual(p.items.map((it) => it.regions));
  });

  it("opens schema 1 projects with no design, the default equipment, and no fabric widths", async () => {
    const p = await acceptanceProject(memoryImageStore());
    const old = structuredClone(p) as unknown as Record<string, unknown>;
    for (const k of ["spec", "equipment", "fabricWidths"]) delete old[k];
    old.schema = 1;
    expect(validateProject(old)).toEqual([]);
    expect(migrateProject(old as unknown as Project)).toEqual({ ...p, spec: null, equipment: null, fabricWidths: {} });
    // the saved store of version 1 is migrated when it loads
    const storage = memoryStorage();
    await storage!.setItem("atelier-studio-projects", { state: { projects: [old], currentId: old.id }, version: 1 });
    const s = createProjectStore(storage as never, memoryImageStore());
    await s.persist.rehydrate();
    expect(s.getState().projects[0]).toMatchObject({ schema: 2, spec: null, equipment: null, fabricWidths: {} });
  });

  it("refuses a project whose design is not a spec", async () => {
    const p = await acceptanceProject(memoryImageStore());
    expect(validateProject({ ...p, spec: { garments: 3 } })).toContain("import.field:spec");
  });

  it("refuses a file that is not a project", async () => {
    const r = await importBundle(
      "x.png",
      new Uint8Array([1, 2, 3]),
      memoryImageStore(),
      {
        projects: new Set(),
        images: new Set(),
      },
      { date: DATE, size },
    );
    expect(r).toEqual({ ok: false, problems: ["import.unknown"] });
  });
});

describe("brief.md", () => {
  it("writes [client] for confirmed items and [proposal] for the rest", async () => {
    const p = await acceptanceProject(memoryImageStore());
    const md = exportBrief(p, WEARER, { date: DATE });
    expect(md).toContain("- [client] height_cm: 116");
    expect(md).toContain("- [client] measurements_cm: chest 61, waist 56.5");
    expect(md).toContain("- [proposal] measurements_cm: neck 27.5");
    expect(md).toContain("- [client] image: brief/inspiration/01-photo.png, photo, note: note for image 1");
    expect(md).toContain("- [client] colour: cochineal, #a4161a, skirt");
    expect(md).toMatch(
      /- \[proposal\] colour: celeste, #6fa8dc, trim, nearest thread DMC \S+ \(.*check on a physical card\)/,
    );
    expect(md).toContain("- [client] neckline: square neckline, from inspiration/01-photo.png region 1");
    expect(md).toContain(
      "- [client] motif: 03-sketch-r2, width_mm 80, flower spray on the bodice, from inspiration/03-sketch.png region 2",
    );
    expect(md).toContain("- [client] colour: region 1 of inspiration/04-swatch.png, #6fa8dc, ground of the swatch");
    expect(md).toContain("- [client] note: The skirt should swing when she turns, comment: from our chat");
    expect(md).toContain("- [client] event: school parade, outdoor, June");
  });

  it("passes `python -m dressgen.brief check --strict` (engine submodule)", async (ctx) => {
    const python = ["python3", "python"].find((c) => {
      try {
        execFileSync(c, ["--version"], { stdio: "ignore" });
        return true;
      } catch {
        return false;
      }
    });
    if (!python) {
      if (process.env.REQUIRE_PYTHON) throw new Error("python is needed for the brief check");
      ctx.skip();
      return;
    }
    const images = memoryImageStore();
    const p = await acceptanceProject(images);
    const zip = await exportBundle(p, WEARER, images, { date: DATE });
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "brief-"));
    const dir = path.join(root, "designs", "parade-dress");
    for (const [name, data] of Object.entries(unzipSync(zip))) {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      fs.writeFileSync(path.join(dir, name), data);
    }
    const env = { ...process.env, DRESSGEN_PROJECT: root, PYTHONPATH: path.join(ROOT, "engine") };
    const r = spawnSync(python, ["-m", "dressgen.brief", "check", "parade-dress", "--strict"], {
      env,
      encoding: "utf8",
    });
    const out = r.stdout + r.stderr;
    expect(r.status, out).toBe(0);
    expect(out).toContain("Flags: 0");
    // the engine drafts from [client] measurements only; the unconfirmed neck value stays a proposal
    expect(out).toContain("Measurements (cm): height 116, chest 61, waist 56.5\n");
  });

  it("reads its own export back into the same brief", async () => {
    const images = memoryImageStore();
    const p = await acceptanceProject(images);
    const md = exportBrief(p, WEARER, { date: DATE });
    const files = new Set(Object.keys(unzipSync(await exportBundle(p, WEARER, images, { date: DATE }))));
    const b = projectFromBrief(parseBrief(md), (f) => files.has(f), DATE);
    expect(b.project.palette.map(({ name, hex, role, status }) => ({ name, hex, role, status }))).toEqual(
      p.palette.map(({ name, hex, role, status }) => ({ name, hex, role, status })),
    );
    expect(b.project.items.filter((it) => b.files.has(it.id))).toHaveLength(5);
    for (const it of b.project.items) {
      const f = b.files.get(it.id);
      if (f) it.image = { id: f, mime: "image/png", width: 8, height: 6, name: f };
    }
    const w = { ...WEARER, ...b.wearer!, id: WEARER.id };
    const again = exportBrief(b.project, w, { date: DATE });
    const lines = (s: string) => s.split("\n").filter((l) => l.startsWith("- ") || l.startsWith("#"));
    expect(lines(again).sort()).toEqual(lines(md).sort());
  });

  it("reads the engine's brief template and writes every item back", () => {
    const tpl = fs.readFileSync(path.join(ROOT, "engine", "templates", "brief.md"), "utf8");
    const parsed = parseBrief(tpl);
    const b = projectFromBrief(parsed, () => false, DATE);
    expect(b.wearer?.values.height?.value).toBe(110);
    expect(b.project.palette[0]).toMatchObject({ name: "cochineal red", hex: "#a4161a", role: "skirt upper part" });
    const w = { id: "w", history: [], ...b.wearer! };
    const back = parseBrief(exportBrief(b.project, w, { date: DATE }));
    const key = (i: { section: string; tag: string; key: string; value: string }) =>
      `${i.section}|${i.tag}|${i.key}|${i.value}`;
    expect(back.items.map(key).sort()).toEqual(parsed.items.map(key).sort());
  });
});
