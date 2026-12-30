/**
 * The conversation on screen at home: what's in it, and what the Coach
 * remembers of it. Something that takes a while belongs to the conversation it
 * was asked in: if another one has been opened by the time it's done, it isn't
 * put in that one.
 */
import { type ReactNode, useCallback, useRef, useState } from "react";

import { Failed } from "./CoachWords";
import { morph } from "./morph";
import type { Item, NewItem } from "./Thread";
import { useLatest } from "./use-latest";

export type Said = { role: "therapist" | "coach"; text: string };

interface Work<T> {
  /** What is being done, while it is. */
  doing: string;
  job: () => Promise<T>;
  /** What the message says once it's done. */
  done: (result: T) => ReactNode;
  tag?: string;
  onRetry?: () => void;
  /** Runs as the message changes, so what it changes moves together with it. */
  onDone?: (result: T) => void;
}

export function useThread(first: () => NewItem[]) {
  const [items, setItems] = useState<Item[]>(() => first().map((item, n) => ({ ...item, id: -n })));
  const [busy, setBusy] = useState(false);
  /** The conversation as plain text, for the Coach to follow. */
  const talk = useRef<Said[]>([]);
  const nextId = useRef(1);
  const begin = useLatest();
  const still = useRef<() => boolean>(() => true);

  const add = useCallback((item: NewItem): number => {
    const id = nextId.current++;
    setItems((list) => [...list, { ...item, id }]);
    return id;
  }, []);
  const replace = useCallback(
    (id: number, item: NewItem) =>
      setItems((list) => list.map((other) => (other.id === id ? { ...item, id } : other))),
    [],
  );
  const drop = useCallback(
    (id: number) => setItems((list) => list.filter((other) => other.id !== id)),
    [],
  );
  /** Takes out every message about someone who is no longer there. */
  const dropTagged = useCallback(
    () => setItems((list) => list.filter((item) => !(item.kind === "coach" && item.tag))),
    [],
  );
  const remember = useCallback(
    (role: Said["role"], text: string) => void talk.current.push({ role, text }),
    [],
  );

  /** Whatever is still being waited for belongs to the past from here on. */
  const moveOn = useCallback(() => {
    still.current = begin();
  }, [begin]);
  /** Another conversation, or a new one: what is on screen goes, and what the Coach was following with it. */
  const open = useCallback(
    (messages: NewItem[] = [], said: Said[] = []) => {
      moveOn();
      setBusy(false);
      talk.current = said;
      setItems(messages.map((item) => ({ ...item, id: nextId.current++ })));
    },
    [moveOn],
  );
  /** Says whether the conversation of this moment is still the one on screen. */
  const here = useCallback(() => {
    const mine = still.current;
    return () => mine === still.current && mine();
  }, []);

  /** The Coach says something. `said` is the same in words, when it should remember it. */
  const coach = useCallback(
    (body: ReactNode, said?: string) => {
      if (said) remember("coach", said);
      return add({ kind: "coach", body });
    },
    [add, remember],
  );

  /** A Coach message that shows what it is doing, then what it did. Null when it failed, or when another conversation is open by then. */
  const working = useCallback(
    async <T,>({ doing, job, done, tag, onRetry, onDone }: Work<T>): Promise<T | null> => {
      const tagged = tag ? { tag } : {};
      const id = add({ kind: "coach", work: doing, ...tagged });
      const isHere = here();
      setBusy(true);
      try {
        const result = await job();
        if (!isHere()) return null;
        morph(() => {
          replace(id, { kind: "coach", body: done(result), ...tagged });
          onDone?.(result);
        });
        return result;
      } catch (error) {
        const again =
          onRetry &&
          (() => {
            drop(id);
            onRetry();
          });
        replace(id, {
          kind: "coach",
          body: <Failed error={error} {...(again ? { onRetry: again } : {})} />,
        });
        return null;
      } finally {
        if (isHere()) setBusy(false);
      }
    },
    [add, replace, drop, here],
  );

  return {
    items,
    busy,
    setBusy,
    talk,
    add,
    replace,
    drop,
    dropTagged,
    remember,
    moveOn,
    open,
    here,
    coach,
    working,
  };
}
export type ThreadControls = ReturnType<typeof useThread>;
