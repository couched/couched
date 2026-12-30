import { describe, expect, it } from "vitest";

import { ago, amount, percent, roundTop, typed } from "./chart";

describe("the axis", () => {
  it("ends on a round number that covers everything", () => {
    expect([0, 1, 3, 7, 12, 41, 180].map((n) => roundTop(n, true))).toEqual([
      2, 2, 4, 10, 20, 50, 200,
    ]);
    expect(roundTop(0.034, false)).toBeCloseTo(0.04);
    expect(roundTop(0, false)).toBe(1);
  });
  it("puts a whole number in the middle for whole things", () => {
    for (let n = 1; n < 500; n++) expect(roundTop(n, true) % 2).toBe(0);
  });
});

it("never rounds a share to nothing or everything", () => {
  expect([
    percent(1, 1000),
    percent(999, 1000),
    percent(1, 3),
    percent(0, 5),
    percent(0, 0),
    percent(5, 5),
  ]).toEqual(["<1%", ">99%", "33%", "0%", "0%", "100%"]);
});

it("reads amounts the way people type them", () => {
  expect(["0.50", "$10", "0,5", "", "0", "ten", "-1", "1.234"].map(amount)).toEqual([
    500_000,
    10_000_000,
    500_000,
    null,
    0,
    undefined,
    undefined,
    undefined,
  ]);
  expect([500_000, 10_000_000, null].map(typed)).toEqual(["0.50", "10", ""]);
});

it("says how long ago in few words", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  expect(
    [
      "2026-12-21T11:59:30Z",
      "2026-12-21T11:20:00Z",
      "2026-12-21T03:00:00Z",
      "2026-12-20T11:00:00Z",
      "2026-12-12T12:00:00Z",
    ].map((iso) => ago(iso, now)),
  ).toEqual(["just now", "40 min ago", "9 h ago", "yesterday", "12 Dec"]);
});
