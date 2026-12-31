// App state: what is shown, wearer profiles, and output settings. Persisted on this device only.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ChartSize, DesignChoice } from "../engine/types";
import type { MeasureValue, Wearer } from "../model/measurements";
import { today } from "../model/measurements";
import { storage } from "./storage";
import type { PrintSettings } from "../output/print/settings";
import { DEFAULT_PRINT } from "../output/print/settings";
import type { ProjectorSettings } from "../output/projector/settings";
import { DEFAULT_PROJECTOR } from "../output/projector/settings";

export type View = "board" | "palette" | "design" | "pattern" | "measure" | "print" | "project";
export type SizeChoice = { kind: "chart"; size: ChartSize } | { kind: "wearer"; wearerId: string };

interface StudioState {
  view: View;
  /** An example design, or "project": the current project's own design. */
  design: DesignChoice;
  size: SizeChoice;
  wearers: Wearer[];
  print: PrintSettings;
  projector: ProjectorSettings;
  setView(v: View): void;
  setDesign(d: DesignChoice): void;
  setSize(s: SizeChoice): void;
  addWearer(label: string): string;
  /** Add a wearer read from a project file; returns the id it is stored under (a new one if the id is taken). */
  importWearer(w: Wearer): string;
  renameWearer(id: string, label: string): void;
  removeWearer(id: string): void;
  setValues(id: string, values: Record<string, MeasureValue>): void;
  saveSnapshot(id: string): void;
  setPrint(p: Partial<PrintSettings>): void;
  setProjector(p: Partial<ProjectorSettings>): void;
}

const newId = (): string => Math.random().toString(36).slice(2, 10);

export const useStudio = create<StudioState>()(
  persist(
    (setState, get) => ({
      view: "pattern",
      design: "D1",
      size: { kind: "chart", size: "110" },
      wearers: [],
      print: DEFAULT_PRINT,
      projector: DEFAULT_PROJECTOR,
      setView: (view) => setState({ view }),
      setDesign: (design) => setState({ design }),
      setSize: (size) => setState({ size }),
      addWearer: (label) => {
        const id = newId();
        setState({ wearers: [...get().wearers, { id, label, values: {}, history: [] }] });
        return id;
      },
      importWearer: (w) => {
        const same = get().wearers.find((x) => x.id === w.id);
        if (same && JSON.stringify(same) === JSON.stringify(w)) return w.id;
        const id = same ? newId() : w.id;
        setState({ wearers: [...get().wearers, { ...w, id }] });
        return id;
      },
      renameWearer: (id, label) => setState({ wearers: get().wearers.map((w) => (w.id === id ? { ...w, label } : w)) }),
      removeWearer: (id) => {
        const s = get();
        setState({
          wearers: s.wearers.filter((w) => w.id !== id),
          size: s.size.kind === "wearer" && s.size.wearerId === id ? { kind: "chart", size: "110" } : s.size,
        });
      },
      setValues: (id, values) => setState({ wearers: get().wearers.map((w) => (w.id === id ? { ...w, values } : w)) }),
      saveSnapshot: (id) =>
        setState({
          wearers: get().wearers.map((w) => {
            if (w.id !== id) return w;
            const values = Object.fromEntries(Object.entries(w.values).map(([k, v]) => [k, v.value]));
            return { ...w, history: [...w.history, { date: today(), values }] };
          }),
        }),
      setPrint: (p) => setState({ print: { ...get().print, ...p } }),
      setProjector: (p) => setState({ projector: { ...get().projector, ...p } }),
    }),
    {
      name: "atelier-studio",
      version: 1,
      storage,
      partialize: (s) => ({
        view: s.view,
        design: s.design,
        size: s.size,
        wearers: s.wearers,
        print: s.print,
        projector: s.projector,
      }),
    },
  ),
);
