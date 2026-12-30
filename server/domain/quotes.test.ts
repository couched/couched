import { expect, it } from "vitest";

import { closed, saidAloud, unquoted } from "./quotes.js";

it("takes the quotation marks and markup off a line", () => {
  expect(unquoted("“I'm fine.”")).toBe("I'm fine.");
  expect(unquoted("Well.<br/>Not really.")).toBe("Well. Not really.");
  expect(unquoted('She said "go", so I went.')).toBe('She said "go", so I went.');
});

it("keeps only what is said aloud", () => {
  expect(saidAloud("(looks away) It's nothing.")).toBe("It's nothing.");
  expect(saidAloud("*sighs* I suppose so.")).toBe("I suppose so.");
  expect(saidAloud("I don't [pauses] know.")).toBe("I don't know.");
});

it("never leaves someone without a line", () => {
  expect(saidAloud("(says nothing)")).toBe("(says nothing)");
});

it("never lets a line end without its full stop", () => {
  expect(closed("I don't know")).toBe("I don't know.");
  expect(closed("Fine. *looks away*")).toBe("Fine. *looks away*");
  expect(closed("Is that it?")).toBe("Is that it?");
});
