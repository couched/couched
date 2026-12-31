import { existsSync } from "node:fs";

import { expect, it } from "vitest";

import { clock, FILM, jump, seenOf } from "./film";

it("says how long it is", () => {
  expect(clock(FILM.seconds)).toBe("1:38");
  expect(clock(65)).toBe("1:05");
});

it("knows how much of each part has been seen", () => {
  const parts = seenOf(FILM, 9.75);
  expect(parts.slice(0, 3).map(({ seen }) => seen)).toEqual([1, 0.5, 0]);
  expect(parts.reduce((all, { long }) => all + long, 0)).toBeCloseTo(FILM.seconds);
});

it("goes to the part before or after", () => {
  expect(jump(FILM, 9, "on")).toBe(11.5);
  expect(jump(FILM, 95, "on")).toBe(95);
  expect(jump(FILM, 20, "back")).toBe(11.5);
  expect(jump(FILM, 12, "back")).toBe(8);
  expect(jump(FILM, 1, "back")).toBe(0);
});

it("has its first picture", () => {
  expect(existsSync(`public${FILM.poster}`)).toBe(true);
});
