/**
 * How much of the page can really be seen: little of it on a phone held
 * sideways, or with its keyboard open. The styles go by `data-room` on the page
 * (styles/low.css).
 *
 * Android makes the page smaller when its keyboard opens. An iPhone lays the
 * keyboard over the page and only says how much is left to see, so there the
 * conversation is given that height, and that place.
 *
 * It changes when that height does, never when the box is left: then a button
 * would move from under the finger that is pressing it.
 */
import { type RefObject, useEffect } from "react";

const LOW = 520;
const LEAST = 300;

/** `writing`: with a phone's keyboard up, in a box that belongs to a conversation. */
export function roomIn(height: number, writing: boolean): string | null {
  const room = [
    height < LOW ? "low" : "",
    writing && height < LOW + 60 ? "writing" : "",
    height < LEAST ? "least" : "",
  ].filter(Boolean);
  return room.length ? room.join(" ") : null;
}

export function useRoomToWrite(): void {
  useEffect(() => {
    const seen = window.visualViewport;
    const root = document.documentElement;
    /** The most that was ever seen at each width: turning the phone changes the width, a keyboard only the height. */
    const most = new Map<number, number>();
    const measure = () => {
      const zoomed = !!seen && Math.abs(seen.scale - 1) > 0.05;
      const height = seen && !zoomed ? seen.height : window.innerHeight;
      const width = window.innerWidth;
      if (!zoomed) most.set(width, Math.max(most.get(width) ?? 0, height));
      const at = document.activeElement;
      const writing =
        height < (most.get(width) ?? 0) * 0.75 &&
        !!at?.matches("textarea, input") &&
        !!at.closest(".dock, .beside") &&
        window.matchMedia("(pointer: coarse)").matches;
      const room = roomIn(height, writing);
      if (room) root.dataset["room"] = room;
      else delete root.dataset["room"];

      const covered = writing && !zoomed && window.innerHeight - height > 100;
      if (covered) {
        window.scrollTo(0, 0); // Safari has pushed the page up to show the box.
        root.style.setProperty("--seen", `${Math.round(height)}px`);
        root.style.setProperty("--seen-top", `${Math.round(seen?.offsetTop ?? 0)}px`);
      } else {
        root.style.removeProperty("--seen");
        root.style.removeProperty("--seen-top");
      }
    };
    measure();
    window.addEventListener("resize", measure);
    seen?.addEventListener("resize", measure);
    seen?.addEventListener("scroll", measure);
    return () => {
      window.removeEventListener("resize", measure);
      seen?.removeEventListener("resize", measure);
      seen?.removeEventListener("scroll", measure);
      delete root.dataset["room"];
    };
  }, []);
}

/** Whoever is reading the last words still sees them when the keyboard opens, or the box grows. */
export function useStayAtEnd(list: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    let height = el.clientHeight;
    const watch = new ResizeObserver(() => {
      const wasAtEnd = el.scrollHeight - el.scrollTop - height < 48;
      const shrank = el.clientHeight < height;
      height = el.clientHeight;
      if (wasAtEnd && shrank) el.scrollTop = el.scrollHeight;
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [list]);
}
