import { type RefObject, useEffect } from "react";

/**
 * While something lies over the page, only it can be reached: the rest is
 * inert, for the keyboard and for a screen reader. The keyboard moves in, and
 * back to where it was afterwards. What dims the page (`data-shade`) stays
 * clickable, because that closes it.
 */
export function useSheet(open: boolean, sheet: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = sheet.current;
    if (!open || !el) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const covered: HTMLElement[] = [];
    for (
      let at: HTMLElement = el;
      at.parentElement && at !== document.body;
      at = at.parentElement
    ) {
      for (const other of at.parentElement.children) {
        if (
          !(other instanceof HTMLElement) ||
          other === at ||
          other.inert ||
          "shade" in other.dataset ||
          other.tagName === "SCRIPT"
        )
          continue;
        other.inert = true;
        covered.push(other);
      }
    }
    if (!el.contains(document.activeElement))
      el.querySelector<HTMLElement>("button, textarea, a[href]")?.focus({ preventScroll: true });
    return () => {
      for (const other of covered) other.inert = false;
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [open, sheet]);
}
