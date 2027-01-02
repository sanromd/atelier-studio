// Text of a vision error code (src/vision): the i18n key vision.reason.<code>, or the general reason.
export function reasonText(t: (k: string) => string, code: string | null): string {
  const key = `vision.reason.${(code ?? "other").replace(/^vision\./, "")}`;
  const s = t(key);
  return s === key ? t("vision.reason.other") : s;
}
