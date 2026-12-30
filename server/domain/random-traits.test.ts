import { describe, expect, it } from "vitest";

import { sampleTraits } from "./random-traits.js";

/** The same "random" numbers every time. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}
const many = Array.from({ length: 400 }, (_, seed) => sampleTraits(seeded(seed + 1)));

describe("someone in a scene", () => {
  it("is always an adult, and varies", () => {
    expect(many.every(({ age }) => age >= 18 && age <= 79)).toBe(true);
    expect(new Set(many.map(({ name }) => name)).size).toBeGreaterThan(30);
    expect(new Set(many.map(({ presenting }) => presenting)).size).toBeGreaterThan(5);
  });

  it("shares no name with anyone they already have", () => {
    const first = sampleTraits(seeded(7));
    for (let seed = 1; seed < 100; seed++) {
      const next = sampleTraits(seeded(seed), [first.name!]).name;
      const parts = first.name!.toLowerCase().split(" ");
      expect(
        next
          ?.toLowerCase()
          .split(" ")
          .some((part) => parts.includes(part)),
      ).not.toBe(true);
    }
  });
});
