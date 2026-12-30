// The "measurement not confirmed" flag (plan section 5.5), shared by the app screens, print pages, and projector.
import { tx } from "../i18n";
import type { DraftState } from "./draft";

/** The flag text, or null when every used value is confirmed (or the pattern is a chart size). */
export function notConfirmedText(ds: DraftState): string | null {
  if (!ds.unconfirmed.length) return null;
  const label = (k: string) => ds.draft?.measurements[k]?.label ?? k;
  return tx("flag.notConfirmed", { keys: ds.unconfirmed.map(label).join(", ") });
}

/** The same flag for printed pages: the instruction first, so a cut-off line keeps it. */
export function notConfirmedPrintText(ds: DraftState): string | null {
  if (!ds.unconfirmed.length) return null;
  const label = (k: string) => ds.draft?.measurements[k]?.label ?? k;
  return tx("flag.notConfirmedPrint", { count: ds.unconfirmed.length, keys: ds.unconfirmed.map(label).join(", ") });
}
