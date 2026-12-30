import { expect, it } from "vitest";

import { recent } from "./recent.js";

const say = (...texts: string[]) => texts.map((text) => ({ text }));

it("keeps the latest whole messages that fit", () => {
  expect(recent(say("aaaa", "bbb", "cc"), { messages: 10, characters: 5 })).toEqual(
    say("bbb", "cc"),
  );
  expect(recent(say("a", "b", "c"), { messages: 2, characters: 100 })).toEqual(say("b", "c"));
  expect(recent(say("far too long"), { messages: 2, characters: 3 })).toEqual([]);
});
