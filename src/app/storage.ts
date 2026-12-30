// Zustand persistence in IndexedDB (idb-keyval). Data stays on this device.
import { del, get, set } from "idb-keyval";
import { createJSONStorage, type StateStorage } from "zustand/middleware";

const idb: StateStorage = {
  getItem: async (name) => (await get<string>(name)) ?? null,
  setItem: (name, value) => set(name, value),
  removeItem: (name) => del(name),
};

/** IndexedDB where the browser has it; memory otherwise (tests, private windows that block it). */
const memory = new Map<string, string>();
const fallback: StateStorage = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => void memory.set(k, v),
  removeItem: (k) => void memory.delete(k),
};

export const storage = createJSONStorage(() => (typeof indexedDB === "undefined" ? fallback : idb));
