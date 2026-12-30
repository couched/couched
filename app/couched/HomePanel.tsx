/**
 * Beside the conversation at home: your patients, your chats and the skills you
 * practised. The latest three of each, and any of them can take the whole panel
 * to be looked through, however many there are.
 */
import { type ReactNode, useEffect, useRef, useState } from "react";

import { type Clearing, DeleteAll } from "./DeleteAll";
import { useDismiss } from "./use-dismiss";
import { ONE_COLUMN, useNarrow } from "./use-narrow";
import { useSheet } from "./use-sheet";

export function HomePanel({
  all,
  open,
  onClose,
  children,
}: {
  /** One list has the whole panel. */ all: boolean;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const over = useNarrow(ONE_COLUMN) && open;
  useDismiss(over, onClose, panel);
  useSheet(over, panel);
  return (
    <aside
      ref={panel}
      className={`beside home-panel${all ? " all" : ""}${open ? " open" : ""}`}
      aria-label="Your patients, chats and practice"
      {...(over ? { role: "dialog", "aria-modal": true } : {})}
    >
      <button className="beside-close" type="button" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <div className="shelves">{children}</div>
    </aside>
  );
}

const LATEST = 3;
/** Fewer than this can be seen at a glance. */
const WORTH_SEARCHING = 10;
/** Added each time the end comes near. */
const STRETCH = 30;

/** Which list has the whole panel, and what is being looked for in it. */
export interface Looking {
  at: string;
  query: string;
}

interface ShelfProps<T> {
  name: string;
  /** Null until they've been read. */
  items: T[] | null;
  /** The list couldn't be read. */
  failed: boolean;
  onRetry: () => void;
  /** Said when there are none. */
  none: string;
  /** The + beside the name: what it does, and doing it. */
  add: { label: string; run: () => void };
  /** The bin beside it: all of them at once. */
  clearing: Clearing;
  looking: Looking | null;
  onLook: (looking: Looking | null) => void;
  /** What can be searched by, as the box says it. */
  by: string;
  finds: (item: T, query: string) => boolean;
  children: (item: T, query: string) => ReactNode;
}

/** One kind of thing, latest first. */
export function Shelf<T>({
  name,
  items,
  failed,
  onRetry,
  none,
  add,
  clearing,
  looking,
  onLook,
  by,
  finds,
  children,
}: ShelfProps<T>) {
  const back = useRef<HTMLButtonElement>(null);
  const seeAll = useRef<HTMLButtonElement>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const bin = useRef<HTMLButtonElement>(null);
  const [sure, setSure] = useState(false);
  const all = looking?.at === name;
  const was = useRef(all);
  useEffect(() => {
    if (all !== was.current) (all ? back : seeAll).current?.focus({ preventScroll: true });
    was.current = all;
  }, [all]);
  if (looking && !all) return null;

  const query = all ? looking.query : "";
  const found = items && (query.trim() ? items.filter((item) => finds(item, query)) : items);
  return (
    <section className="shelf" aria-label={name}>
      <header>
        {all ? (
          <button
            ref={back}
            className="shelf-back"
            type="button"
            aria-label="Back to everything"
            onClick={() => onLook(null)}
          >
            <svg aria-hidden="true">
              <use href="#i-back" />
            </svg>
          </button>
        ) : null}
        <h2>{name}</h2>
        {/* One of them can be deleted by itself, and what a search leaves out would go too. */}
        {!failed && items && items.length > 1 && !query.trim() ? (
          <button
            ref={bin}
            className="bin"
            type="button"
            aria-label={`Delete all ${clearing.things}`}
            title={`Delete all ${clearing.things}`}
            aria-expanded={sure}
            disabled={clearing.busy}
            onClick={() => setSure((now) => !now)}
          >
            <svg aria-hidden="true">
              <use href="#i-trash" />
            </svg>
          </button>
        ) : null}
        <button
          ref={plus}
          className="add"
          type="button"
          aria-label={add.label}
          title={add.label}
          onClick={add.run}
        >
          +
        </button>
        {all && items && items.length > WORTH_SEARCHING ? (
          <input
            className="shelf-search"
            type="search"
            aria-label={`Search ${name.toLowerCase()}`}
            placeholder={`Search by ${by}`}
            value={query}
            onChange={(event) => onLook({ at: name, query: event.target.value })}
          />
        ) : null}
        {sure && !failed && items?.length && !query.trim() ? (
          <DeleteAll
            {...clearing}
            count={items.length}
            onClose={() => {
              setSure(false);
              bin.current?.focus();
            }}
            onDone={() => {
              plus.current?.focus();
              onLook(null);
              clearing.onDone();
            }}
          />
        ) : null}
      </header>
      {failed ? (
        <div className="none-yet">
          <p>Couldn&rsquo;t load these.</p>
          <button className="small-btn" type="button" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : !found ? null : !items?.length ? (
        <p className="none-yet">{none}</p>
      ) : !found.length ? (
        <p className="none-yet" role="status">
          Nothing found for &ldquo;{query.trim()}&rdquo;.
        </p>
      ) : all ? (
        <Endless key={query} items={found}>
          {(item) => children(item, query)}
        </Endless>
      ) : (
        <ul>{found.slice(0, LATEST).map((item) => children(item, query))}</ul>
      )}
      {!all && !failed && items && items.length > LATEST ? (
        <button
          ref={seeAll}
          className="see-all"
          type="button"
          onClick={() => onLook({ at: name, query: "" })}
        >
          See all
        </button>
      ) : null}
    </section>
  );
}

/** A long list, drawn a stretch at a time as you scroll. */
function Endless<T>({ items, children }: { items: T[]; children: (item: T) => ReactNode }) {
  const [shown, setShown] = useState(STRETCH);
  const end = useRef<HTMLDivElement>(null);
  const more = items.length > shown;
  useEffect(() => {
    if (!more || !end.current) return;
    const watch = new IntersectionObserver(
      ([entry]) => entry?.isIntersecting && setShown((now) => now + STRETCH),
      { root: end.current.closest(".shelves"), rootMargin: "400px" },
    );
    watch.observe(end.current);
    return () => watch.disconnect();
  }, [more, shown]);
  return (
    <>
      <ul>{items.slice(0, shown).map(children)}</ul>
      {more ? <div ref={end} /> : null}
    </>
  );
}
