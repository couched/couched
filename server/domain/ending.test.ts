import { expect, it } from "vitest";

import { endingBegins } from "./ending.js";

const note = { speaker: "note" };
const you = { speaker: "therapist" };
const them = { speaker: "patient" };

it("begins at the note that the therapist stops there", () => {
  expect(endingBegins([note, you, them, note, them, note])).toBe(3);
  // Also when they then never came back.
  expect(endingBegins([note, you, them, note, them, note, note])).toBe(3);
});
it("begins at the goodbye that ended it", () => {
  expect(endingBegins([note, you, them, note, you, them, note])).toBe(4);
  // And at last words before it was ended early.
  expect(endingBegins([note, you, them, you, note, them, note])).toBe(3);
});
it("never takes how the session opened, or a change to the patient", () => {
  expect(endingBegins([note, note, them, note])).toBe(1);
  expect(endingBegins([note, them, note])).toBe(1);
  expect(endingBegins([note, you, them, { ...note, kind: "changed" }, them, note])).toBe(4);
});
