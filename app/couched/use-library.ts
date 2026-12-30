/** What someone has made here: their patients, their chats with the Coach and the scenes they practised. */
import { useCallback, useMemo, useState } from "react";

import { api, type ChatSummary, type PatientSummary, type SceneSummary } from "./api";
import { useLatest } from "./use-latest";

export interface Kept<T> {
  /** Null until they've been read. */
  items: T[] | null;
  /** They couldn't be read; the list says so and offers to try again. */
  failed: boolean;
  /** Reads them again. Never throws. */
  refresh: () => Promise<void>;
  /** Takes one out at once, without waiting for the list to be read again. */
  without: (id: string) => void;
  /** Nothing is left, whatever was still being read. */
  clear: () => void;
}

/** `read` has to stay the same function from one render to the next. */
function useKept<T extends { id: string }>(read: () => Promise<T[]>): Kept<T> {
  const [items, setItems] = useState<T[] | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useLatest();
  const refresh = useCallback(async () => {
    const still = latest();
    try {
      const list = await read();
      if (!still()) return;
      setItems(list);
      setFailed(false);
    } catch {
      if (still()) setFailed(true);
    }
  }, [read, latest]);
  const without = useCallback(
    (id: string) => setItems((list) => list && list.filter((item) => item.id !== id)),
    [],
  );
  const clear = useCallback(() => {
    latest();
    setItems([]);
    setFailed(false);
  }, [latest]);
  return useMemo(
    () => ({ items, failed, refresh, without, clear }),
    [items, failed, refresh, without, clear],
  );
}

const readPatients = async () => (await api.listPatients()).patients;
const readChats = async () => (await api.listChats()).chats;
const readScenes = async () => (await api.listScenes()).scenes;

export interface Library {
  patients: Kept<PatientSummary>;
  chats: Kept<ChatSummary>;
  scenes: Kept<SceneSummary>;
}

export function useLibrary(): Library {
  return {
    patients: useKept(readPatients),
    chats: useKept(readChats),
    scenes: useKept(readScenes),
  };
}
