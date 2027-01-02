// ML selection (plan section 10.5): the device setting, the model cache, the download at first use, and the vision
// worker. The setting is stored in IndexedDB under its own key, outside the project store, so no project file or
// design pack carries it. Every file comes from this site unless the manifest names another host; a file from
// another host waits for the user's yes in the host dialog.
import * as Comlink from "comlink";
import { create } from "zustand";
import { get as idbGet, set as idbSet } from "idb-keyval";
import bundled from "./manifest.json";
import workerUrl from "./worker.ts?worker&url";
import type { VisionApi } from "./worker";
import type { Manifest, ManifestFile, PromptPoint, SegmentResult, Segmenter } from "./types";

export const CACHE_NAME = "atelier-vision";
const SETTING_KEY = "atelier-vision-setting";
const CHANNEL = "atelier-vision";

/** Why ML selection cannot run here: no model in this build, no WebAssembly SIMD, or no model cache. */
export type Support = "ok" | "noModel" | "noSimd" | "noCache";
/** "declined": the user said "Not now" in the host dialog. */
export type Phase = "idle" | "host" | "declined" | "downloading" | "ready" | "error";

interface Setting {
  enabled: boolean;
  /** Other hosts the user allowed in the host dialog. */
  hosts: string[];
}

export interface VisionState {
  /** False until `initVision` has read the setting. */
  loaded: boolean;
  enabled: boolean;
  support: Support;
  phase: Phase;
  /** Bytes downloaded and the total of the files still missing, from the manifest. */
  done: number;
  total: number;
  /** i18n code of the last error. */
  error: string | null;
  /** Hosts waiting for the user's yes in the host dialog. */
  hosts: string[];
  /** Bytes freed by the last turn-off, from the manifest; null when there is nothing to report. */
  freed: number | null;
  /** False when the page is not cross-origin isolated: the model runs on one thread. */
  isolated: boolean;
}

export const useVision = create<VisionState>(() => ({
  loaded: false,
  enabled: true,
  support: "ok",
  phase: "idle",
  done: 0,
  total: 0,
  error: null,
  hosts: [],
  freed: null,
  isolated: typeof crossOriginIsolated !== "undefined" && crossOriginIsolated,
}));
const patch = (p: Partial<VisionState>) => useVision.setState(p);

/**
 * The manifest bundled with the app. The end-to-end tests put a fixture manifest in
 * `globalThis.__ATELIER_VISION_MANIFEST__` before the app loads (plan section 10.5: "a small fixture model through
 * the same manifest"); nothing else sets it.
 */
export function manifest(): Manifest {
  const over = (globalThis as { __ATELIER_VISION_MANIFEST__?: Manifest }).__ATELIER_VISION_MANIFEST__;
  return over ?? (bundled as Manifest);
}
const base = () => (typeof location === "undefined" ? "http://localhost/" : location.href);
const abs = (url: string) => new URL(url, base()).href;
const hostOf = (url: string) => new URL(url, base()).origin;
const foreign = (f: ManifestFile) => hostOf(f.url) !== hostOf(base());
/** Every cache key the current app expects: the manifest files and the worker chunk. */
const expected = (): string[] => [...manifest().files.map((f) => abs(f.url)), abs(workerUrl)];
const totalBytes = (files: ManifestFile[]) => files.reduce((s, f) => s + f.bytes, 0);

// ------------------------------------------------------------------ setting (IndexedDB, memory where it is blocked)
let memory: Setting | null = null;
let useMemory = false;
async function readSetting(): Promise<Setting> {
  if (!useMemory)
    try {
      const v = await idbGet<Setting>(SETTING_KEY);
      return v ?? { enabled: true, hosts: [] };
    } catch {
      useMemory = true;
    }
  return memory ?? { enabled: true, hosts: [] };
}
async function writeSetting(s: Setting): Promise<void> {
  memory = s;
  if (!useMemory)
    try {
      await idbSet(SETTING_KEY, s);
    } catch {
      useMemory = true;
    }
}

// ------------------------------------------------------------------ support
const SIMD_TEST = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
]);
export const hasSimd = (): boolean => typeof WebAssembly !== "undefined" && WebAssembly.validate(SIMD_TEST);

async function cacheWritable(): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  try {
    // a cache of its own, so a new install keeps no model cache before the first use
    const name = `${CACHE_NAME}-probe`;
    await (await caches.open(name)).put(abs("/vision/probe"), new Response("1"));
    await caches.delete(name);
    return true;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ worker (module-level singleton)
interface WorkerHandle {
  endpoint: Comlink.Endpoint;
  terminate(): void;
}
/** Makes the vision worker from the cached worker chunk (from its own address in development). */
async function cachedWorker(): Promise<WorkerHandle> {
  if (import.meta.env.DEV) {
    const w = new Worker(workerUrl, { type: "module" });
    return { endpoint: w, terminate: () => w.terminate() };
  }
  const hit = await (await caches.open(CACHE_NAME)).match(abs(workerUrl));
  if (!hit) throw new Error("vision.notCached");
  const url = URL.createObjectURL(new Blob([await hit.blob()], { type: "text/javascript" }));
  const w = new Worker(url, { type: "module" });
  return {
    endpoint: w,
    terminate: () => {
      w.terminate();
      URL.revokeObjectURL(url);
    },
  };
}
let makeWorker: () => Promise<WorkerHandle> = cachedWorker;
/** Unit tests replace the worker with one on a MessageChannel. */
export function setWorkerFactory(f: (() => Promise<WorkerHandle>) | null): void {
  makeWorker = f ?? cachedWorker;
}

let remote: Comlink.Remote<VisionApi> | null = null;
let handle: WorkerHandle | null = null;
/** Rejects when the running worker fails; every call to the worker races it, so none waits for ever. */
let crashed: Promise<never> = new Promise(() => undefined);
/** The image being encoded or encoded last; later calls for the same image share it. */
let encoding: { key: string; done: Promise<number> } | null = null;

/** Time allowed for a new worker to answer its first call: a worker script that fails to load never answers. */
const START_MS = 30_000;

async function createWorker(signal: AbortSignal): Promise<void> {
  if (remote) return;
  const h = await makeWorker();
  const r = Comlink.wrap<VisionApi>(h.endpoint);
  const m = manifest();
  const threads = useVision.getState().isolated ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 1)) : 1;
  const target = h.endpoint as Partial<Worker>;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onError = () => {};
  const failed = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("vision.workerFailed")), START_MS);
    onError = () => reject(new Error("vision.workerFailed"));
    target.addEventListener?.("error", onError);
    // turning the switch off ends the start at once
    signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
  });
  try {
    await Promise.race([r.configure(m.files, m.model!, threads, base()), failed]);
  } catch (e) {
    h.terminate();
    throw e;
  } finally {
    clearTimeout(timer);
    target.removeEventListener?.("error", onError);
  }
  handle = h;
  remote = r;
  // a worker that fails later (out of memory, a crash) ends, and the calls waiting on it fail
  crashed = new Promise<never>((_, reject) =>
    target.addEventListener?.("error", () => {
      if (handle !== h) return;
      endWorker();
      patch({ phase: "error", error: "vision.workerFailed" });
      reject(new Error("vision.workerFailed"));
    }),
  );
  crashed.catch(() => undefined);
}

/** A call to the worker that fails if the worker fails. */
const call = <T>(p: Promise<T>): Promise<T> => Promise.race([p, crashed]);

/** True while a vision worker exists (for tests). */
export const workerRunning = (): boolean => remote !== null;

function endWorker(): void {
  handle?.terminate();
  handle = null;
  remote = null;
  encoding = null;
}

// ------------------------------------------------------------------ download
let controller: AbortController | null = null;
let running: Promise<void> | null = null;

async function hex(buf: ArrayBuffer): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Fetch one file whole, check it, and only then put it in the cache, so a stopped download leaves no part file. */
async function fetchInto(cache: Cache, url: string, signal: AbortSignal, f: ManifestFile | null): Promise<void> {
  const mode = hostOf(url) === hostOf(base()) ? "same-origin" : "cors";
  const res = await fetch(url, { signal, credentials: "omit", mode });
  if (!res.ok || !res.body) throw new Error("vision.fetchFailed");
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    if (f) patch({ done: useVision.getState().done + value.length });
  }
  const blob = new Blob(parts as BlobPart[], { type: res.headers.get("content-type") ?? "application/octet-stream" });
  if (f && (blob.size !== f.bytes || (await hex(await blob.arrayBuffer())) !== f.sha256))
    throw new Error("vision.badFile");
  signal.throwIfAborted();
  await cache.put(url, new Response(blob, { headers: { "content-type": blob.type } }));
}

async function missing(): Promise<{ files: ManifestFile[]; chunk: boolean }> {
  const cache = await caches.open(CACHE_NAME);
  const have = new Set((await cache.keys()).map((r) => r.url));
  return { files: manifest().files.filter((f) => !have.has(abs(f.url))), chunk: !have.has(abs(workerUrl)) };
}

/** Delete cache entries that the current manifest does not list (an older model, runtime, or worker chunk). */
async function dropStale(): Promise<void> {
  const cache = await caches.open(CACHE_NAME);
  const keep = new Set(expected());
  for (const r of await cache.keys()) if (!keep.has(r.url)) await cache.delete(r);
}

async function download(signal: AbortSignal): Promise<void> {
  await dropStale();
  const need = await missing();
  const setting = await readSetting();
  signal.throwIfAborted();
  const hosts = [...new Set(need.files.filter(foreign).map((f) => hostOf(f.url)))].filter(
    (h) => !setting.hosts.includes(h),
  );
  if (hosts.length) {
    patch({ phase: "host", hosts });
    return;
  }
  if (need.files.length) patch({ phase: "downloading", done: 0, total: totalBytes(need.files), error: null });
  const cache = await caches.open(CACHE_NAME);
  if (need.chunk) await fetchInto(cache, abs(workerUrl), signal, null);
  for (const f of need.files) await fetchInto(cache, abs(f.url), signal, f);
  signal.throwIfAborted();
  await createWorker(signal);
  if (signal.aborted) {
    endWorker();
    signal.throwIfAborted();
  }
  patch({ phase: "ready", error: null });
}

/**
 * Called when the marker tool opens a photo: with ML selection on, download what is missing (a first use or a
 * download cut short), then create the vision worker. The manual marker works all the while.
 */
export async function ensureVision(): Promise<void> {
  // a download that is being stopped ends first, so a quick off and on starts a new one
  if (running && controller?.signal.aborted) await running;
  const st = useVision.getState();
  if (!st.loaded || !st.enabled || st.support !== "ok" || st.phase === "host" || st.phase === "declined") return;
  if (st.phase === "ready" && remote) return;
  if (running) return running;
  const c = new AbortController();
  controller = c;
  const run = download(c.signal)
    .catch((e: Error) => {
      if (c.signal.aborted) return;
      patch({ phase: "error", error: e.message.startsWith("vision.") ? e.message : "vision.failed" });
    })
    .finally(() => {
      if (running === run) {
        running = null;
        controller = null;
      }
    });
  running = run;
  return run;
}

/** The user's answer in the host dialog. */
export async function answerHosts(allow: boolean): Promise<void> {
  const { hosts } = useVision.getState();
  if (!allow) {
    patch({ phase: "declined", hosts: [] });
    return;
  }
  const s = await readSetting();
  await writeSetting({ ...s, hosts: [...new Set([...s.hosts, ...hosts])] });
  patch({ phase: "idle", hosts: [] });
  await ensureVision();
}

/** After "Not now" in the host dialog: ask again. */
export function askHostsAgain(): Promise<void> {
  patch({ phase: "idle" });
  return ensureVision();
}

/** Stop a download, end the worker, and empty the model cache. Returns the bytes freed, from the manifest. */
async function clearModel(): Promise<number> {
  controller?.abort();
  await running;
  endWorker();
  if (typeof caches === "undefined") return 0;
  let freed = 0;
  const cache = await caches.open(CACHE_NAME);
  const have = new Set((await cache.keys()).map((r) => r.url));
  for (const f of manifest().files) if (have.has(abs(f.url))) freed += f.bytes;
  await caches.delete(CACHE_NAME);
  return freed;
}

let channel: BroadcastChannel | null = null;

/** Switch changes run one after another, so a quick off and on cannot delete the files of the new download. */
let switching: Promise<void> = Promise.resolve();

/** The switch. Off: stop and delete everything. On: download now (the marker tool is open). */
export function setVisionEnabled(on: boolean): Promise<void> {
  // the switch shows the new state at once, and "off" stops a download at once; the rest follows in order
  if (on) patch({ enabled: true, phase: "idle", freed: null, error: null });
  else {
    patch({ enabled: false });
    controller?.abort();
  }
  const run = switching.then(() => applySwitch(on));
  switching = run.catch(() => undefined);
  return run;
}

async function applySwitch(on: boolean): Promise<void> {
  const s = await readSetting();
  await writeSetting({ ...s, enabled: on });
  channel?.postMessage({ enabled: on });
  // a newer change of the switch has already set the state: this one only saved its setting
  if (useVision.getState().enabled !== on) return;
  if (on) return ensureVision();
  const freed = await clearModel();
  if (!useVision.getState().enabled) patch({ phase: "idle", done: 0, total: 0, hosts: [], freed });
}

let initing: Promise<void> | null = null;

/** Read the setting and check support at start. Off: delete any cache left. On: drop stale entries. */
export function initVision(): Promise<void> {
  initing ??= start().catch(() => {
    initing = null;
  });
  return initing;
}

async function start(): Promise<void> {
  const s = await readSetting();
  const m = manifest();
  const support: Support = !m.model ? "noModel" : !hasSimd() ? "noSimd" : !(await cacheWritable()) ? "noCache" : "ok";
  patch({ enabled: s.enabled, support, loaded: true });
  if (typeof BroadcastChannel !== "undefined" && !channel) {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (e: MessageEvent<{ enabled: boolean }>) => {
      // "on" from another tab: download at this tab's next use of the marker tool
      if (e.data.enabled) patch({ enabled: true, phase: "idle", freed: null, error: null });
      else {
        // "off": the other tab empties the cache; this one stops its download and ends its worker
        patch({ enabled: false, phase: "idle", done: 0, total: 0, hosts: [] });
        controller?.abort();
        const h = handle;
        void (running ?? Promise.resolve()).then(() => {
          if (handle === h) endWorker();
        });
      }
    };
  }
  if (typeof caches === "undefined") return;
  if (!s.enabled) {
    await caches.delete(CACHE_NAME);
    return;
  }
  if (support !== "ok" || !(await caches.has(CACHE_NAME))) return;
  // An update that changed only the worker chunk: fetch the new chunk now, with no message.
  await dropStale();
  const need = await missing();
  if (!need.files.length && need.chunk) {
    const c = new AbortController();
    await fetchInto(await caches.open(CACHE_NAME), abs(workerUrl), c.signal, null).catch(() => undefined);
  }
}

// ------------------------------------------------------------------ the Segmenter the marker tool uses
export const visionSegmenter: Segmenter = {
  async prepare(key, image) {
    await ensureVision();
    const r = remote;
    if (!r) throw new Error("vision.notReady");
    if (encoding?.key !== key) {
      const done = createImageBitmap(image).then((bmp) => call(r.encode(key, Comlink.transfer(bmp, [bmp]))));
      encoding = { key, done };
      done.catch(() => {
        if (encoding?.done === done) encoding = null;
      });
    }
    return encoding.done;
  },
  async segment(key: string, points: PromptPoint[]): Promise<SegmentResult | null> {
    if (!remote) throw new Error("vision.notReady");
    return call(remote.segment(key, points));
  },
};
