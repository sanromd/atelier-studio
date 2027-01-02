// ML selection setting, model cache, and download (plan section 10.5), in Node with an in-memory Cache Storage,
// a fetch stub, and a vision worker on a MessageChannel. The browser paths run in the end-to-end tests.
import { createHash } from "node:crypto";
import * as Comlink from "comlink";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Manifest } from "../../src/vision/types";

type Ml = typeof import("../../src/vision/ml");

// IndexedDB through idb-keyval, in memory, shared by every module instance (a reload keeps it)
const idb = vi.hoisted(() => new Map<string, unknown>());
vi.mock("idb-keyval", () => ({
  get: async (k: string) => idb.get(k),
  set: async (k: string, v: unknown) => void idb.set(k, structuredClone(v)),
}));

// ------------------------------------------------------------------ in-memory Cache Storage
class MemCache {
  store = new Map<string, Blob>();
  async put(url: string | Request, res: Response) {
    this.store.set(typeof url === "string" ? url : url.url, await res.blob());
  }
  async match(url: string) {
    const b = this.store.get(url);
    return b ? new Response(b) : undefined;
  }
  async keys() {
    return [...this.store.keys()].map((url) => ({ url }) as Request);
  }
  async delete(r: string | Request) {
    return this.store.delete(typeof r === "string" ? r : r.url);
  }
}
class MemCaches {
  caches = new Map<string, MemCache>();
  async open(n: string) {
    if (!this.caches.has(n)) this.caches.set(n, new MemCache());
    return this.caches.get(n)!;
  }
  async has(n: string) {
    return this.caches.has(n);
  }
  async delete(n: string) {
    return this.caches.delete(n);
  }
}

// ------------------------------------------------------------------ files and fetch
const bytes = (n: number, v: number) => new Uint8Array(n).fill(v);
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const FILES: Record<string, Uint8Array> = {
  "/vision/rt.mjs": bytes(100, 1),
  "/vision/rt.wasm": bytes(3000, 2),
  "/vision/enc.onnx": bytes(2000, 3),
  "/vision/dec.onnx": bytes(1000, 4),
};
const KEYS = ["runtime-mjs", "runtime-wasm", "encoder", "decoder"] as const;
const info = {
  id: "fixture",
  name: "fixture",
  licence: "MIT",
  side: 1024,
  mean: [0, 0, 0],
  std: [1, 1, 1],
  grid: 256,
  masks: 4,
  io: { image: "image", embedding: "embedding", points: "points", masks: "masks" },
};
function manifestFor(files: Record<string, Uint8Array>, over: Partial<Manifest> = {}): Manifest {
  return {
    runtime: { name: "onnxruntime-web", version: "x", licence: "MIT" },
    model: info as Manifest["model"],
    files: Object.entries(files).map(([url, b], i) => ({ key: KEYS[i], url, bytes: b.length, sha256: sha(b) })),
    ...over,
  };
}

let served: Record<string, Uint8Array>;
/** Requests for model files (not the worker chunk). */
const fileRequests = () =>
  requests.filter((u) => !u.startsWith("http://localhost/") || u.startsWith("http://localhost/vision/"));
let requests: string[];
let hold: ((u: string) => boolean) | null;
function fetchStub(url: string, init: RequestInit = {}) {
  const u = new URL(url, "http://localhost/");
  requests.push(u.href);
  const local = u.origin === "http://localhost";
  // any other path on this site is the worker chunk
  const body =
    served[local ? u.pathname : u.href] ?? (local && !u.pathname.startsWith("/vision/") ? bytes(50, 9) : null);
  if (!body) return Promise.resolve(new Response("missing", { status: 404 }));
  const stall = hold?.(u.href);
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(body.slice(0, Math.ceil(body.length / 2)));
      if (stall) {
        init.signal?.addEventListener("abort", () => c.error(new DOMException("aborted", "AbortError")));
        return;
      }
      c.enqueue(body.slice(Math.ceil(body.length / 2)));
      c.close();
    },
  });
  return Promise.resolve(new Response(stream, { status: 200 }));
}

// ------------------------------------------------------------------ fake vision worker on a MessageChannel
let workers: { terminated: boolean; configured: unknown[]; encodes: number; port: MessagePort }[];
function installFakeWorker(ml: Ml) {
  ml.setWorkerFactory(async () => {
    const { port1, port2 } = new MessageChannel();
    const rec = { terminated: false, configured: [] as unknown[], encodes: 0, port: port1 };
    workers.push(rec);
    Comlink.expose(
      {
        configure: (...a: unknown[]) => void rec.configured.push(a),
        encode: async () => {
          rec.encodes++;
          await new Promise((r) => setTimeout(r, 300));
          return 5;
        },
        segment: async () => ({
          outline: [
            [0, 0],
            [1, 0],
            [0, 1],
          ],
          score: 0.9,
          area: 0.5,
        }),
      },
      port2,
    );
    return {
      endpoint: port1,
      terminate: () => {
        rec.terminated = true;
        port1.close();
        port2.close();
      },
    };
  });
}

let mem: MemCaches;
async function load(m: Manifest = manifestFor(FILES)): Promise<Ml> {
  (globalThis as Record<string, unknown>).__ATELIER_VISION_MANIFEST__ = m;
  vi.resetModules();
  const ml = await import("../../src/vision/ml");
  installFakeWorker(ml);
  return ml;
}
const visionKeys = async () => [...((await mem.caches.get("atelier-vision")?.keys()) ?? [])].map((r) => r.url);

beforeEach(() => {
  mem = new MemCaches();
  served = { ...FILES };
  requests = [];
  hold = null;
  workers = [];
  idb.clear();
  vi.stubGlobal("caches", mem);
  vi.stubGlobal("fetch", vi.fn(fetchStub));
  // a stand-in bitmap that can be transferred over a MessageChannel
  vi.stubGlobal("createImageBitmap", async () => new ArrayBuffer(8));
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (globalThis as Record<string, unknown>).__ATELIER_VISION_MANIFEST__;
});

describe("ML selection", () => {
  it("is on in a new install and requests no file before the marker tool opens a photo", async () => {
    const ml = await load();
    await ml.initVision();
    const s = ml.useVision.getState();
    expect(s.enabled).toBe(true);
    expect(s.support).toBe("ok");
    expect(requests).toEqual([]);
    expect(await mem.has("atelier-vision")).toBe(false);
  });

  it("downloads every file once at first use, shows the manifest total, then works from the cache", async () => {
    const ml = await load();
    await ml.initVision();
    const totals: number[] = [];
    const un = ml.useVision.subscribe((s) => s.phase === "downloading" && totals.push(s.total));
    await ml.ensureVision();
    un();
    expect(totals[0]).toBe(6100);
    expect(ml.useVision.getState().phase).toBe("ready");
    expect(ml.useVision.getState().done).toBe(6100);
    const files = fileRequests();
    expect(files.sort()).toEqual(
      Object.keys(FILES)
        .map((p) => `http://localhost${p}`)
        .sort(),
    );
    expect(requests.every((u) => u.startsWith("http://localhost/"))).toBe(true);
    expect(await visionKeys()).toHaveLength(5); // four files and the worker chunk
    expect(workers).toHaveLength(1);
    expect(await ml.visionSegmenter.segment("a", [{ at: [0.5, 0.5], add: true }])).toMatchObject({ score: 0.9 });

    // a new page load with a complete cache makes no request
    requests = [];
    const again = await load();
    await again.initVision();
    await again.ensureVision();
    expect(requests).toEqual([]);
    expect(again.useVision.getState().phase).toBe("ready");
  });

  it("rejects a file that does not match the manifest and keeps nothing of it", async () => {
    served["/vision/enc.onnx"] = bytes(2000, 7);
    const ml = await load();
    await ml.initVision();
    await ml.ensureVision();
    const s = ml.useVision.getState();
    expect(s.phase).toBe("error");
    expect(s.error).toBe("vision.badFile");
    expect(await visionKeys()).not.toContain("http://localhost/vision/enc.onnx");
    // retry after the file is right
    served["/vision/enc.onnx"] = FILES["/vision/enc.onnx"];
    await ml.ensureVision();
    expect(ml.useVision.getState().phase).toBe("ready");
  });

  it("resumes a download cut short: only the missing files are fetched at the next use", async () => {
    hold = (u) => u.endsWith("dec.onnx");
    const ml = await load();
    await ml.initVision();
    const first = ml.ensureVision();
    await vi.waitFor(() => expect(requests.some((u) => u.endsWith("dec.onnx"))).toBe(true));
    // the page closes mid-download: a new load sees what was cached
    requests = [];
    hold = null;
    const next = await load();
    await next.initVision();
    await next.ensureVision();
    expect(fileRequests()).toEqual(["http://localhost/vision/dec.onnx"]);
    void first;
  });

  it("turning it off stops a download with no part file, ends the worker, empties the cache, and says what it freed", async () => {
    const ml = await load();
    await ml.initVision();
    await ml.ensureVision();
    expect(ml.workerRunning()).toBe(true);
    await ml.setVisionEnabled(false);
    expect(ml.workerRunning()).toBe(false);
    expect(workers[0].terminated).toBe(true);
    expect(await mem.has("atelier-vision")).toBe(false);
    expect(ml.useVision.getState().freed).toBe(6100);

    // on again (the marker is open, so it downloads at once), then off during the download
    hold = (u) => u.endsWith("enc.onnx");
    const dl = ml.setVisionEnabled(true);
    await vi.waitFor(() => expect(ml.useVision.getState().phase).toBe("downloading"));
    await vi.waitFor(() => expect(requests.filter((u) => u.endsWith("enc.onnx")).length).toBe(2));
    await ml.setVisionEnabled(false);
    await dl;
    expect(await mem.has("atelier-vision")).toBe(false);
    expect(ml.useVision.getState().phase).toBe("idle");
  });

  it("turning it off right after the download starts stops it at once", async () => {
    hold = () => true;
    const ml = await load();
    await ml.initVision();
    const dl = ml.ensureVision();
    const off = ml.setVisionEnabled(false);
    expect(ml.useVision.getState().enabled).toBe(false); // the switch shows off at once
    await Promise.all([dl, off]);
    expect(await mem.has("atelier-vision")).toBe(false);
    expect(ml.workerRunning()).toBe(false);
    expect(ml.useVision.getState().phase).toBe("idle");
  });

  it("a worker that never answers fails the start with a retry, instead of hanging", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const ml = await load();
      ml.setWorkerFactory(async () => {
        const { port1 } = new MessageChannel();
        return { endpoint: port1, terminate: () => port1.close() };
      });
      await ml.initVision();
      const dl = ml.ensureVision();
      await vi.waitFor(() => expect(requests.length).toBeGreaterThan(4));
      await vi.advanceTimersByTimeAsync(31_000);
      await dl;
      expect(ml.useVision.getState()).toMatchObject({ phase: "error", error: "vision.workerFailed" });
      expect(ml.workerRunning()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("encodes a photo once, however many clicks come before the encoding ends", async () => {
    const ml = await load();
    await ml.initVision();
    await ml.ensureVision();
    const img = new Blob(["x"]);
    await Promise.all([ml.visionSegmenter.prepare("a", img), ml.visionSegmenter.prepare("a", img)]);
    await ml.visionSegmenter.prepare("a", img);
    expect(workers[0].encodes).toBe(1);
    await ml.visionSegmenter.prepare("b", img);
    expect(workers[0].encodes).toBe(2);
  });

  it("a quick off and on leaves the new download and its files alone", async () => {
    const ml = await load();
    await ml.initVision();
    await ml.ensureVision();
    const off = ml.setVisionEnabled(false);
    const on = ml.setVisionEnabled(true);
    await Promise.all([off, on]);
    expect(ml.useVision.getState()).toMatchObject({ enabled: true, phase: "ready" });
    expect(await visionKeys()).toHaveLength(5);
    expect(ml.workerRunning()).toBe(true);
  });

  it("a worker that fails after its start ends, and the calls waiting on it fail", async () => {
    const ml = await load();
    await ml.initVision();
    await ml.ensureVision();
    const pending = ml.visionSegmenter.prepare("a", new Blob(["x"]));
    await vi.waitFor(() => expect(workers[0].encodes).toBe(1), { interval: 5 });
    workers[0].port.dispatchEvent(new Event("error"));
    await expect(pending).rejects.toThrow("vision.workerFailed");
    expect(ml.workerRunning()).toBe(false);
    expect(ml.useVision.getState()).toMatchObject({ phase: "error", error: "vision.workerFailed" });
    // the next use starts a new worker from the cache
    await ml.ensureVision();
    expect(ml.workerRunning()).toBe(true);
    expect(workers).toHaveLength(2);
  });

  it("tries the start-up check again after it failed", async () => {
    const ml = await load();
    let broken = true;
    vi.stubGlobal("caches", {
      open: (n: string) => mem.open(n),
      delete: (n: string) => mem.delete(n),
      has: async (n: string) => {
        if (broken) throw new Error("broken");
        return mem.has(n);
      },
    });
    await ml.initVision();
    broken = false;
    await ml.ensureVision(); // loaded: the first check read the setting and the support
    expect(ml.useVision.getState().phase).toBe("ready");
    await ml.setVisionEnabled(false);
    await (await mem.open("atelier-vision")).put("http://localhost/vision/rt.wasm", new Response("x"));
    // the failed start-up check runs again: with the setting off, it deletes the cache left
    await ml.initVision();
    expect(await mem.has("atelier-vision")).toBe(false);
  });

  it("keeps the setting across a reload, outside the project store, and deletes a cache left while it reads off", async () => {
    const ml = await load();
    await ml.initVision();
    await ml.setVisionEnabled(false);
    expect([...idb.keys()]).toEqual(["atelier-vision-setting"]);
    await (await mem.open("atelier-vision")).put("http://localhost/vision/rt.wasm", new Response("x"));
    const next = await load();
    await next.initVision();
    expect(next.useVision.getState().enabled).toBe(false);
    expect(await mem.has("atelier-vision")).toBe(false);
    await next.ensureVision();
    expect(requests).toEqual([]);
  });

  it("after an update that changes only the worker chunk, fetches it at start with no message and drops the old one", async () => {
    const ml = await load();
    await ml.initVision();
    await ml.ensureVision();
    const c = await mem.open("atelier-vision");
    const chunk = (await visionKeys()).find((u) => !Object.keys(FILES).some((f) => u.endsWith(f)))!;
    await c.delete(chunk);
    await c.put("http://localhost/assets/old-worker.js", new Response("old"));
    requests = [];
    const next = await load();
    const phases: string[] = [];
    next.useVision.subscribe((s) => phases.push(s.phase));
    await next.initVision();
    expect(requests).toEqual([chunk]);
    expect(await visionKeys()).not.toContain("http://localhost/assets/old-worker.js");
    expect(phases).not.toContain("downloading");
  });

  it("after a change of a model file, deletes the old file and downloads the new one at the next use", async () => {
    const ml = await load();
    await ml.initVision();
    await ml.ensureVision();
    const { "/vision/enc.onnx": _, ...rest } = FILES;
    void _;
    const changed = {
      "/vision/rt.mjs": rest["/vision/rt.mjs"],
      "/vision/rt.wasm": rest["/vision/rt.wasm"],
      "/vision/enc2.onnx": bytes(2500, 5),
      "/vision/dec.onnx": rest["/vision/dec.onnx"],
    };
    served = { ...served, ...changed };
    requests = [];
    const next = await load(manifestFor(changed));
    await next.initVision();
    expect(requests).toEqual([]);
    expect(await visionKeys()).not.toContain("http://localhost/vision/enc.onnx");
    await next.ensureVision();
    expect(fileRequests()).toEqual(["http://localhost/vision/enc2.onnx"]);
  });

  it("asks before the first request to another host", async () => {
    const files = { ...FILES };
    delete files["/vision/enc.onnx"];
    const other = "https://models.example.org/enc.onnx";
    const all = {
      "/vision/rt.mjs": files["/vision/rt.mjs"],
      "/vision/rt.wasm": files["/vision/rt.wasm"],
      [other]: FILES["/vision/enc.onnx"],
      "/vision/dec.onnx": files["/vision/dec.onnx"],
    };
    served = { ...served, [other]: FILES["/vision/enc.onnx"] };
    const ml = await load(manifestFor(all));
    await ml.initVision();
    await ml.ensureVision();
    expect(ml.useVision.getState().phase).toBe("host");
    expect(ml.useVision.getState().hosts).toEqual(["https://models.example.org"]);
    expect(requests).toEqual([]);
    await ml.answerHosts(false);
    expect(ml.useVision.getState().phase).toBe("declined");
    await ml.ensureVision();
    expect(requests).toEqual([]);
    await ml.askHostsAgain();
    expect(ml.useVision.getState().phase).toBe("host");
    await ml.answerHosts(true);
    expect(requests).toContain(other);
    expect(ml.useVision.getState().phase).toBe("ready");
  });

  it("is disabled with its reason without a model, without a writable cache, or without SIMD", async () => {
    let ml = await load(manifestFor(FILES, { model: null }));
    await ml.initVision();
    expect(ml.useVision.getState().support).toBe("noModel");
    vi.stubGlobal("caches", {
      open: () => Promise.reject(new Error("SecurityError")),
      has: async () => false,
      delete: async () => false,
    });
    ml = await load();
    await ml.initVision();
    expect(ml.useVision.getState().support).toBe("noCache");
    await ml.ensureVision();
    expect(requests).toEqual([]);
    vi.stubGlobal("caches", mem);
    const validate = WebAssembly.validate;
    WebAssembly.validate = () => false;
    try {
      ml = await load();
      await ml.initVision();
      expect(ml.useVision.getState().support).toBe("noSimd");
    } finally {
      WebAssembly.validate = validate;
    }
  });

  it("turning it off in one tab ends the worker in the other", async () => {
    const a = await load();
    await a.initVision();
    await a.ensureVision();
    const b = await load();
    await b.initVision();
    await b.ensureVision();
    expect(b.workerRunning()).toBe(true);
    await a.setVisionEnabled(false);
    await vi.waitFor(() => expect(b.workerRunning()).toBe(false));
    expect(b.useVision.getState().enabled).toBe(false);
  });
});
