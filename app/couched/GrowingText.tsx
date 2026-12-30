/**
 * A text box as tall as what is in it. CSS does that (`field-sizing`), but not
 * on an iPhone or a Firefox that's a little older: there it is measured.
 */
import { type ComponentProps, type RefObject, useLayoutEffect, useRef } from "react";

type Props = Omit<ComponentProps<"textarea">, "ref"> & {
  box?: RefObject<HTMLTextAreaElement | null>;
};

const growsByItself = () => CSS.supports("field-sizing", "content");

function fit(el: HTMLTextAreaElement | null): void {
  if (!el || growsByItself()) return;
  el.style.height = "auto";
  // Nothing to measure while it isn't on screen.
  if (el.scrollHeight) el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
}

export function GrowingText({ box, onInput, ...props }: Props) {
  const own = useRef<HTMLTextAreaElement>(null);
  const ref = box ?? own;
  useLayoutEffect(() => fit(ref.current)); // Words can also be put there, or taken out, by the page.
  return (
    <textarea
      {...props}
      ref={ref}
      onInput={(event) => {
        fit(event.currentTarget);
        onInput?.(event);
      }}
    />
  );
}
