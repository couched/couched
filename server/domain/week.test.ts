import { expect, it } from "vitest";

import { kindOfWeek } from "./week.js";

const at = (week: number, task = 0) => {
  const draws = [week, task];
  return kindOfWeek(() => draws.shift() ?? 0);
};

it("is mostly an ordinary week, and seldom a serious one", () => {
  const thousand = Array.from({ length: 1000 }, (_, n) => at(n / 1000).week);
  const share = (kind: string) => thousand.filter((week) => week.includes(kind)).length / 1000;
  expect(share("ordinary")).toBeCloseTo(0.4, 2);
  expect(share("better")).toBeCloseTo(0.2, 2);
  expect(share("harder")).toBeCloseTo(0.33, 2);
  expect(share("serious")).toBeCloseTo(0.07, 2);
});

it("draws what became of a task on its own", () => {
  expect(at(0, 0.1).task).toBe("they did it");
  expect(at(0, 0.5).task).toContain("some of it");
  expect(at(0, 0.7).task).toContain("slipped");
  expect(at(0, 0.99).task).toContain("didn't want to");
});
