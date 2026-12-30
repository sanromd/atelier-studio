import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "../../src/i18n/en.json";
import { ROOT } from "./helpers";

function files(dir: string): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
const has = (key: string): boolean =>
  key
    .split(".")
    .reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), en) !==
  undefined;

describe("i18n", () => {
  it("has an English string for every literal key used in the source", () => {
    const missing: string[] = [];
    for (const f of files(path.join(ROOT, "src")).filter((f) => /\.(ts|tsx)$/.test(f))) {
      const src = fs.readFileSync(f, "utf8");
      for (const m of src.matchAll(/\b(?:t|tx)\(\s*"([a-zA-Z0-9_.]+)"/g))
        if (!has(m[1])) missing.push(`${path.relative(ROOT, f)}: ${m[1]}`);
      for (const m of src.matchAll(/\b(?:t|tx)\(\s*`([a-zA-Z0-9_.]+)\.\$\{/g))
        if (!has(m[1])) missing.push(`${path.relative(ROOT, f)}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });
});
