import fs from "node:fs";
import path from "node:path";
import "../../src/i18n";
import { adaptDraft, adaptMeta, seamNames } from "../../src/engine/adapt";
import type { ApiDraft, ApiMeta, Draft, EngineMeta } from "../../src/engine/types";

export const ROOT = path.resolve(__dirname, "../..");
/** The engine's precomputed answers (dressgen.api format). */
export const DATA = path.join(ROOT, "engine", "webapp", "data", "api");

export function apiMeta(): ApiMeta {
  return JSON.parse(fs.readFileSync(path.join(DATA, "meta.json"), "utf8")) as ApiMeta;
}
export function apiDraft(design: string, size: string): ApiDraft {
  return JSON.parse(fs.readFileSync(path.join(DATA, `${design}_${size}.json`), "utf8")) as ApiDraft;
}
export function chartDraft(design: string, size: string): Draft {
  return adaptDraft(apiDraft(design, size), seamNames(apiMeta()));
}
export function meta(): EngineMeta {
  return adaptMeta(apiMeta());
}
