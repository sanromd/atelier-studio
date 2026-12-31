// Saved design projects (Zustand, persisted to IndexedDB on this device). Image blobs are in the image store.
import { create, type StoreApi, type UseBoundStore, type Mutate } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";
import { storage as defaultStorage } from "../app/storage";
import { images as defaultImages, forgetImageUrl, type ImageStore } from "./images";
import {
  migrateProject,
  newProject,
  now,
  type BoardItem,
  type BriefLine,
  type Project,
  type Region,
  type Swatch,
} from "./project";
import type { Spec } from "../engine/types";

type Patch<T> = Partial<Omit<T, "id">>;

export interface ProjectsState {
  projects: Project[];
  currentId: string | null;
  create(title: string): string;
  select(id: string): void;
  remove(id: string): Promise<void>;
  /** Add a project read from a file. Its images must already be in the image store. */
  insert(p: Project): void;
  update(patch: Patch<Pick<Project, "title" | "freedom" | "wearerId" | "design" | "equipment" | "fabricWidths">>): void;
  /** Replace the project's design (spec). */
  setSpec(spec: Spec | null): void;
  addItem(item: BoardItem): void;
  updateItem(itemId: string, patch: Patch<BoardItem>): void;
  removeItem(itemId: string): Promise<void>;
  addRegion(itemId: string, r: Region): void;
  updateRegion(itemId: string, regionId: string, patch: Patch<Region>): void;
  removeRegion(itemId: string, regionId: string): void;
  addSwatches(s: Swatch[]): void;
  updateSwatch(id: string, patch: Patch<Swatch>): void;
  removeSwatch(id: string): void;
  addBriefLine(l: BriefLine): void;
  updateBriefLine(id: string, patch: Patch<BriefLine>): void;
  removeBriefLine(id: string): void;
}

type Persisted = Pick<ProjectsState, "projects" | "currentId">;

/** Image deletions run one after another; an import waits for them so a freed image id is not reused early. */
let pending: Promise<void> = Promise.resolve();
export const imagesSettled = (): Promise<void> => pending;

export function createProjectStore(
  storage: PersistStorage<Persisted> | undefined = defaultStorage as unknown as PersistStorage<Persisted>,
  imageStore: ImageStore = defaultImages,
): UseBoundStore<Mutate<StoreApi<ProjectsState>, [["zustand/persist", Persisted]]>> {
  return create<ProjectsState>()(
    persist(
      (setState, get) => {
        /** Change the current project and stamp its modified time. */
        const edit = (f: (p: Project) => Project) => {
          const { projects, currentId } = get();
          setState({ projects: projects.map((p) => (p.id === currentId ? { ...f(p), modified: now() } : p)) });
        };
        const editItem = (itemId: string, f: (it: BoardItem) => BoardItem) =>
          edit((p) => ({ ...p, items: p.items.map((it) => (it.id === itemId ? f(it) : it)) }));
        const dropImages = (items: BoardItem[]): Promise<void> => {
          pending = pending.then(async () => {
            for (const it of items)
              if (it.image) {
                forgetImageUrl(it.image.id);
                await imageStore.remove(it.image.id);
              }
          });
          return pending;
        };
        return {
          projects: [],
          currentId: null,
          create: (title) => {
            const p = newProject(title);
            setState({ projects: [...get().projects, p], currentId: p.id });
            return p.id;
          },
          select: (id) => setState({ currentId: id }),
          remove: async (id) => {
            const gone = get().projects.find((p) => p.id === id);
            const rest = get().projects.filter((p) => p.id !== id);
            setState({ projects: rest, currentId: get().currentId === id ? (rest[0]?.id ?? null) : get().currentId });
            if (gone) await dropImages(gone.items);
          },
          insert: (p) => setState({ projects: [...get().projects, p], currentId: p.id }),
          update: (patch) => edit((p) => ({ ...p, ...patch })),
          setSpec: (spec) => edit((p) => ({ ...p, spec })),
          addItem: (item) => edit((p) => ({ ...p, items: [...p.items, item] })),
          updateItem: (itemId, patch) => editItem(itemId, (it) => ({ ...it, ...patch })),
          removeItem: async (itemId) => {
            const cur = get().projects.find((p) => p.id === get().currentId);
            const item = cur?.items.find((it) => it.id === itemId);
            edit((p) => ({ ...p, items: p.items.filter((it) => it.id !== itemId) }));
            if (item) await dropImages([item]);
          },
          addRegion: (itemId, r) => editItem(itemId, (it) => ({ ...it, regions: [...it.regions, r] })),
          updateRegion: (itemId, regionId, patch) =>
            editItem(itemId, (it) => ({
              ...it,
              regions: it.regions.map((r) => (r.id === regionId ? { ...r, ...patch } : r)),
            })),
          removeRegion: (itemId, regionId) =>
            editItem(itemId, (it) => ({ ...it, regions: it.regions.filter((r) => r.id !== regionId) })),
          addSwatches: (s) => edit((p) => ({ ...p, palette: [...p.palette, ...s] })),
          updateSwatch: (id, patch) =>
            edit((p) => ({ ...p, palette: p.palette.map((s) => (s.id === id ? { ...s, ...patch } : s)) })),
          removeSwatch: (id) => edit((p) => ({ ...p, palette: p.palette.filter((s) => s.id !== id) })),
          addBriefLine: (l) => edit((p) => ({ ...p, briefLines: [...p.briefLines, l] })),
          updateBriefLine: (id, patch) =>
            edit((p) => ({ ...p, briefLines: p.briefLines.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),
          removeBriefLine: (id) => edit((p) => ({ ...p, briefLines: p.briefLines.filter((l) => l.id !== id) })),
        };
      },
      {
        name: "atelier-studio-projects",
        version: 2,
        storage,
        // version 1 stored schema-1 projects: they gain an empty spec, the default equipment, and no fabric widths
        migrate: (state) => {
          const s = state as Persisted;
          return { ...s, projects: (s.projects ?? []).map((p) => migrateProject(p as Project)) };
        },
        partialize: (s): Persisted => ({ projects: s.projects, currentId: s.currentId }),
      },
    ),
  );
}

export const useProjects = createProjectStore();

export const currentProject = (s: Pick<ProjectsState, "projects" | "currentId">): Project | null =>
  s.projects.find((p) => p.id === s.currentId) ?? null;
