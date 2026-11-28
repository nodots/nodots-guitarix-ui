import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { EngineStore, type EngineSnapshot } from "./EngineStore";

const EngineContext = createContext<EngineStore | null>(null);

export function EngineProvider({ store, children }: { store: EngineStore; children: ReactNode }) {
  useEffect(() => {
    store.start();
    return () => store.stop();
  }, [store]);
  return <EngineContext.Provider value={store}>{children}</EngineContext.Provider>;
}

export function useEngineStore(): EngineStore {
  const store = useContext(EngineContext);
  if (!store) throw new Error("useEngineStore must be used inside <EngineProvider>");
  return store;
}

export function useEngine(): EngineSnapshot {
  const store = useEngineStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

export function numberValue(v: unknown): number {
  return typeof v === "number" ? v : typeof v === "boolean" ? Number(v) : 0;
}
