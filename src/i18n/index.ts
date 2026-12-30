// All user-facing text goes through i18next keys (English only for now).
// Namespace "translation": the app's own strings (en.json).
// Namespace "engine": the engine's text codes (engine/webapp/data/api/strings_en.json, written by the engine).
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import engineEn from "../../engine/webapp/data/api/strings_en.json";
import type { ApiText, ApiValue } from "../engine/types";

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en, engine: engineEn } },
  lng: "en",
  fallbackLng: "en",
  ns: ["translation", "engine"],
  defaultNS: "translation",
  interpolation: { escapeValue: false },
  initAsync: false,
});

// Number formats used by the engine's templates ({{value, f1}}); they match Python's format codes.
const fmt = i18n.services.formatter;
fmt?.add("f0", (v: unknown) => Number(v).toFixed(0));
fmt?.add("f1", (v: unknown) => Number(v).toFixed(1));
fmt?.add("f2", (v: unknown) => Number(v).toFixed(2));
fmt?.add("g", (v: unknown) => String(Number(Number(v).toPrecision(6))));
fmt?.add("semicolons", (v: unknown) => (Array.isArray(v) ? v.join("; ") : String(v)));

/** Translate in plain modules (no React). */
export const tx = (key: string, values?: Record<string, unknown>): string =>
  String(i18n.t(key, (values ?? {}) as never));

function value(v: ApiValue, keepList: boolean): unknown {
  if (Array.isArray(v)) {
    const items = v.map((x) => value(x, false));
    return keepList ? items : items.join(", ");
  }
  if (v && typeof v === "object") return tt(v);
  return v;
}

/** Render an engine text code ({code, values}) in the current language. */
export function tt(text: ApiText | null | undefined): string {
  if (!text) return "";
  const tpl = i18n.getResource(i18n.language, "engine", text.code) as unknown;
  if (typeof tpl !== "string") return text.code;
  const replace: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(text.values))
    replace[k] = value(v, new RegExp(`\\{\\{\\s*${k}\\s*,\\s*semicolons\\s*\\}\\}`).test(tpl));
  return String(i18n.t(text.code, { ns: "engine", replace } as never));
}

export default i18n;
