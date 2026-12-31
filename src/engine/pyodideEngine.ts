// PyodideEngine: the Engine interface backed by a Web Worker that runs the Python engine.
// The worker is a module-level singleton (CLAUDE.md): React StrictMode mounts components twice in
// development, and a worker made inside a component would load Pyodide twice.
import * as Comlink from "comlink";
import type { ApiDraft, ApiError, DraftRequest, Engine } from "./types";
import type { WorkerApi } from "./worker";

let remote: Comlink.Remote<WorkerApi> | null = null;

function worker(): Comlink.Remote<WorkerApi> {
  if (!remote) {
    remote = Comlink.wrap<WorkerApi>(new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }));
  }
  return remote;
}

export const pyodideEngine: Engine = {
  ready: () => worker().ready(),
  draft: (req: DraftRequest): Promise<ApiDraft | ApiError> => worker().draft(req),
  transfer: (key, scale, spec, m) => worker().transfer(key, scale, spec, m),
};
