// All user-facing text goes through i18next keys (English only for now).
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  initAsync: false,
});

/** Translate in plain modules (no React). */
export const tx = (key: string, values?: Record<string, unknown>): string =>
  String(i18n.t(key, (values ?? {}) as never));

export default i18n;
