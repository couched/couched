import { expect, it } from "vitest";

import { anyOf } from "./patterns.js";

it("matches when any one of them does, and is the same as writing them out", () => {
  const either = anyOf([/sleep(ing)?/, /\bnights?\b/]);
  expect(either).toEqual(/sleep(ing)?|\bnights?\b/i);
  expect(either.test("Bad NIGHTS")).toBe(true);
  expect(either.test("knights")).toBe(false);
});

it("can be wrapped, and given other flags", () => {
  const whole = anyOf([/me/, /you/], { flags: "", within: (any) => String.raw`\b(${any})\b` });
  expect(whole).toEqual(/\b(me|you)\b/);
  expect(whole.test("ME")).toBe(false);
});
