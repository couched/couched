import { expect, it } from "vitest";

import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { readFacts } from "./profile-facts.js";

const read = (tool: unknown) =>
  readFacts({ demographics: "Twenty-one", work: "" }, RUTH.intake, createFakeEngine([{ tool }]));

it("gives what the text tells, and leaves out what it doesn't", async () => {
  expect(await read({ age: 21, pronouns: null, occupation: " " })).toEqual({ age: 21 });
  expect(await read({ age: 34, pronouns: "she/her", occupation: "Nurse" })).toEqual({
    age: 34,
    pronouns: "she/her",
    occupation: "Nurse",
  });
});

it("takes no age a patient can't have", async () => {
  expect(await read({ age: 210, pronouns: null, occupation: null })).toEqual({});
});
