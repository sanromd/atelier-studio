// Image blobs of the inspiration board, in their own IndexedDB store so the project state stays small
// (plan section 4.2). Data stays on this device. Memory in place of IndexedDB where the browser has none (tests).
import { createStore, del, get, keys, set, type UseStore } from "idb-keyval";

export interface ImageStore {
  put(id: string, data: Blob): Promise<void>;
  get(id: string): Promise<Blob | undefined>;
  remove(id: string): Promise<void>;
  ids(): Promise<string[]>;
}

export function memoryImageStore(): ImageStore {
  const m = new Map<string, Blob>();
  return {
    put: async (id, b) => void m.set(id, b),
    get: async (id) => m.get(id),
    remove: async (id) => void m.delete(id),
    ids: async () => [...m.keys()],
  };
}

function idbImageStore(): ImageStore {
  let store: UseStore | null = null;
  const s = () => (store ??= createStore("atelier-studio-images", "images"));
  return {
    put: (id, b) => set(id, b, s()),
    get: (id) => get<Blob>(id, s()),
    remove: (id) => del(id, s()),
    ids: async () => (await keys(s())).map(String),
  };
}

export const images: ImageStore = typeof indexedDB === "undefined" ? memoryImageStore() : idbImageStore();

/** Object URLs of image blobs, made once per image and kept while the app runs. */
const urls = new Map<string, Promise<string | null>>();
export function imageUrl(id: string, store: ImageStore = images): Promise<string | null> {
  let u = urls.get(id);
  if (!u) {
    u = store.get(id).then((b) => (b ? URL.createObjectURL(b) : null));
    urls.set(id, u);
  }
  return u;
}
export function forgetImageUrl(id: string): void {
  const u = urls.get(id);
  urls.delete(id);
  void u?.then((x) => x && URL.revokeObjectURL(x));
}

/** Pixel size of an image blob (browser only). */
export async function imageSize(blob: Blob): Promise<{ width: number; height: number }> {
  const bmp = await createImageBitmap(blob);
  const out = { width: bmp.width, height: bmp.height };
  bmp.close();
  return out;
}
