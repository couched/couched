import { existsSync } from "node:fs";

import { expect, it } from "vitest";

import { clock, FILMS, jump, seenOf } from "./film";

const { wide } = FILMS;

it("says how long it is", () => {
  expect(clock(wide.seconds)).toBe("1:38");
  expect(clock(FILMS.tall.seconds)).toBe("1:25");
});

it("knows how much of each part has been seen", () => {
  const parts = seenOf(wide, 9.75);
  expect(parts.slice(0, 3).map(({ seen }) => seen)).toEqual([1, 0.5, 0]);
  expect(parts.reduce((all, { long }) => all + long, 0)).toBeCloseTo(wide.seconds);
});

it("goes to the part before or after", () => {
  expect(jump(wide, 9, "on")).toBe(11.5);
  expect(jump(wide, 95, "on")).toBe(95);
  expect(jump(wide, 20, "back")).toBe(11.5);
  expect(jump(wide, 12, "back")).toBe(8);
  expect(jump(wide, 1, "back")).toBe(0);
});

it("has the first picture of each", () => {
  for (const { poster } of Object.values(FILMS)) expect(existsSync(`public${poster}`)).toBe(true);
});
