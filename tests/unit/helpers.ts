import fs from "node:fs";
import path from "node:path";
import type { EngineDraft, EngineMeta } from "../../src/engine/types";

export const ROOT = path.resolve(__dirname, "../..");
export const DATA = path.join(ROOT, "engine", "webapp", "data");

export function chartDraft(design: string, size: string): EngineDraft {
  return JSON.parse(fs.readFileSync(path.join(DATA, `${design}_${size}.json`), "utf8")) as EngineDraft;
}
export function meta(): EngineMeta {
  return JSON.parse(fs.readFileSync(path.join(DATA, "meta.json"), "utf8")) as EngineMeta;
}
