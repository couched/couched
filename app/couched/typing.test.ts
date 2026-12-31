import { describe, expect, it } from "vitest";

import { typedAt } from "./typing";

const TEXTS = ["Who?", "A nurse.", "A widower."];
const shown = (ms: number) => {
  const { turn, letters } = typedAt(TEXTS, ms);
  return TEXTS[turn]?.slice(0, letters);
};
/** Everything seen in full, in the order it was seen. */
const inFull = (ms: number) => {
  const seen: number[] = [];
  for (let at = 0; at < ms; at += 10) {
    const { turn, busy } = typedAt(TEXTS, at);
    if (!busy && seen.at(-1) !== turn) seen.push(turn);
  }
  return seen;
};

describe("typedAt", () => {
  it("begins with the question already there, and keeps it for a while", () => {
    expect(shown(0)).toBe("Who?");
    expect(shown(11_900)).toBe("Who?");
    expect(shown(12_900)).toMatch(/^A n/);
  });

  it("goes through all of them, and then begins again", () => {
    expect(inFull(50_000).slice(0, 5)).toEqual([0, 1, 2, 0, 1]);
  });

  it("only ever adds or wipes from the end", () => {
    let before = typedAt(TEXTS, 0);
    for (let at = 5; at < 50_000; at += 5) {
      const now = typedAt(TEXTS, at);
      // From one to the next, it's empty in between.
      const step =
        now.turn === before.turn ? now.letters - before.letters : now.letters + before.letters;
      expect(Math.abs(step)).toBeLessThan(2);
      before = now;
    }
  });
});
