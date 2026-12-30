import { expect, it } from "vitest";

import { partsOf } from "./speaking";

it("takes the words and the movements in turn, each after the one before it", () => {
  const { parts, takes } = partsOf("*crosses arms* It's fine. *looks away*");
  expect(parts.map(({ text, does }) => [text, does])).toEqual([
    ["crosses arms", true],
    [" It's fine. ", false],
    ["looks away", true],
  ]);
  const [arms, words, away] = parts.map(({ at }) => at) as [number, number, number];
  expect(arms).toBeLessThan(words);
  expect(words).toBeLessThan(away);
  expect(away).toBeLessThan(takes);
});

it("takes longer the more there is to say", () => {
  expect(partsOf("No.").takes).toBeLessThan(partsOf("No, not really, not lately.").takes);
});
