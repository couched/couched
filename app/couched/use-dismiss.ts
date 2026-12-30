import { type RefObject, useEffect, useRef } from "react";

/**
 * For things that open over the page: Escape or a press outside closes them,
 * and the keyboard moves in when they open and back when they close.
 */
export function useDismiss(
  open: boolean,
  close: () => void,
  inside: RefObject<HTMLElement | null>,
  options: { focus?: boolean } = {},
) {
  const closing = useRef(close);
  closing.current = close;
  const { focus = false } = options;
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (focus) inside.current?.querySelector<HTMLElement>("button, textarea, a[href]")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closing.current();
    };
    const onPress = (event: PointerEvent) => {
      if (event.target instanceof Node && !inside.current?.contains(event.target))
        closing.current();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
      if (focus && before?.isConnected) before.focus();
    };
  }, [open, focus, inside]);
}
