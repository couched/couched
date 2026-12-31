/**
 * What the homepage's box says while it's empty: the question, then patients
 * someone could describe, typed out as if by hand. For the eye only; the box
 * has its own label. The letters still to come hold their place, so no word
 * jumps to the next line, and the box is as tall as the longest from the start.
 */
import { useEffect, useEffectEvent, useState } from "react";

import { typedAt } from "./typing";

interface Props {
  texts: readonly string[];
  /** Over as soon as they write something of their own. */
  playing: boolean;
  /** Another one begins, or none. */
  onTurn: (turn: number) => void;
}

export function Examples({ texts, playing, onTurn }: Props) {
  const [now, setNow] = useState(() => typedAt(texts, 0));
  const turned = useEffectEvent(onTurn);
  useEffect(() => {
    if (!playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const began = performance.now();
    let frame = requestAnimationFrame(function next() {
      const then = typedAt(texts, performance.now() - began);
      setNow((last) =>
        last.turn === then.turn && last.letters === then.letters && last.busy === then.busy
          ? last
          : then,
      );
      frame = requestAnimationFrame(next);
    });
    return () => {
      cancelAnimationFrame(frame);
      setNow(typedAt(texts, 0));
    };
  }, [playing, texts]);
  useEffect(() => turned(playing ? now.turn : 0), [playing, now.turn]);

  const text = texts[now.turn] ?? "";
  return (
    <>
      {texts.map((one) => (
        <span className="example room" aria-hidden="true" key={one}>
          {one}
        </span>
      ))}
      {playing ? (
        <span className="example now" aria-hidden="true">
          {text.slice(0, now.letters)}
          {/* Blinking after the question, it only distracts. */}
          {now.turn === 0 && !now.busy ? null : (
            <i className={now.busy ? "cursor" : "cursor waiting"} />
          )}
          <span className="to-come">{text.slice(now.letters)}</span>
        </span>
      ) : null}
    </>
  );
}
