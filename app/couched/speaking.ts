/**
 * A reply that has just come is said, not shown: letter by letter, with what
 * they do meanwhile drawn in when its turn comes. The words are all there from
 * the start, for a screen reader and so that nothing moves; the ones still to
 * come are only painted see-through (`::highlight(to-come)`, conversation.css).
 */
const FIRST = 150;
const LETTER = 20;
/** A movement is seen for this long before the words go on. */
const MOVEMENT = 700;

export interface Part {
  text: string;
  /** Something they do, not something they say. */
  does: boolean;
  /** When it begins, in milliseconds. */
  at: number;
}

/** The words and the movements in a reply (*crosses arms*), when each begins, and how long all of it takes. */
export function partsOf(reply: string): { parts: Part[]; takes: number } {
  let at = FIRST;
  const parts = reply
    .split(/(\*[^*\n]+\*)/)
    .filter(Boolean)
    .map((piece): Part => {
      const does = /^\*[^*]+\*$/.test(piece);
      const part = { text: does ? piece.slice(1, -1) : piece, does, at };
      at += does ? MOVEMENT : piece.length * LETTER;
      return part;
    });
  return { parts, takes: at };
}

/** Older browsers can't, and people who prefer less motion shouldn't have to wait for it. */
export const canSpeak = (): boolean =>
  typeof Highlight !== "undefined" &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const TO_COME = "to-come";

/** Lets the words come one letter at a time. Returns what stops it, and then all of them are there. */
export function speak(words: { node: Text; at: number }[]): () => void {
  const hidden = CSS.highlights.get(TO_COME) ?? new Highlight();
  CSS.highlights.set(TO_COME, hidden);
  let ranges: Range[] = [];
  let frame = 0;
  const clear = () => ranges.forEach((range) => hidden.delete(range));
  const began = performance.now();
  const show = () => {
    const now = performance.now() - began;
    clear();
    ranges = words.flatMap(({ node, at }) => {
      const said = Math.max(0, Math.floor((now - at) / LETTER));
      if (said >= node.length) return [];
      const range = new Range();
      range.setStart(node, said);
      range.setEnd(node, node.length);
      hidden.add(range);
      return [range];
    });
    if (ranges.length) frame = requestAnimationFrame(show);
  };
  show();
  return () => {
    cancelAnimationFrame(frame);
    clear();
  };
}
