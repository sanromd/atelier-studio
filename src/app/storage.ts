// Zustand persistence in IndexedDB (idb-keyval). Data stays on this device.
import { del, get, set } from "idb-keyval";
import { createJSONStorage, type StateStorage } from "zustand/middleware";

/** Writes not yet committed to IndexedDB, for the "Saving…" and "Saved" indicator. */
let writing = 0;
const listeners = new Set<() => void>();
export const savePending = (): number => writing;
export function onSaveChange(f: () => void): () => void {
  listeners.add(f);
  return () => void listeners.delete(f);
}
function track<T>(p: Promise<T>): Promise<T> {
  writing++;
  listeners.forEach((f) => f());
  return p.finally(() => {
    writing--;
    listeners.forEach((f) => f());
  });
}

const idb: StateStorage = {
  getItem: async (name) => (await get<string>(name)) ?? null,
  setItem: (name, value) => track(set(name, value)),
  removeItem: (name) => track(del(name)),
};

/** IndexedDB where the browser has it; memory otherwise (tests, private windows that block it). */
const memory = new Map<string, string>();
const fallback: StateStorage = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => void memory.set(k, v),
  removeItem: (k) => void memory.delete(k),
};

export const storage = createJSONStorage(() => (typeof indexedDB === "undefined" ? fallback : idb));
