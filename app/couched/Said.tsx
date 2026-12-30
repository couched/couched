/** What a patient says, with what they do meanwhile (*crosses arms*) set apart from the words. */
import { useLayoutEffect, useRef } from "react";

import { partsOf, speak } from "./speaking";

export function Said({ text }: { text: string }) {
  return partsOf(text).parts.map(({ text: piece, does }, index) =>
    does ? (
      <em key={index} className="does">
        {piece}
      </em>
    ) : (
      piece
    ),
  );
}

/** The same, as they say it: letter by letter. */
export function Saying({ text }: { text: string }) {
  const line = useRef<HTMLSpanElement>(null);
  const { parts } = partsOf(text);
  useLayoutEffect(() => {
    // One child for each part, in the same order.
    const nodes = [...(line.current?.childNodes ?? [])];
    return speak(
      partsOf(text).parts.flatMap(({ at }, index) => {
        const node = nodes[index];
        return node instanceof Text ? [{ node, at }] : [];
      }),
    );
  }, [text]);
  return (
    <span ref={line} className="saying">
      {parts.map(({ text: piece, does, at }, index) =>
        does ? (
          <em key={index} className="does" style={{ animationDelay: `${at}ms` }}>
            {piece}
          </em>
        ) : (
          piece
        ),
      )}
    </span>
  );
}
