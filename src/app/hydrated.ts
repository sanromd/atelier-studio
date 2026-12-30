import { useSyncExternalStore } from "react";

interface Persisted {
  persist: { hasHydrated(): boolean; onFinishHydration(f: () => void): () => void };
}

/**
 * True once a persisted store has read its saved state. Views wait for it, so a click before then is not
 * overwritten by the saved state, and a write before then does not replace the saved projects.
 */
export function useHydrated(store: Persisted): boolean {
  return useSyncExternalStore(
    (f) => store.persist.onFinishHydration(f),
    () => store.persist.hasHydrated(),
  );
}
