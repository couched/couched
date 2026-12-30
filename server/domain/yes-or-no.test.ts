import { expect, it } from "vitest";

import { yesOrNo } from "./yes-or-no.js";

const answers = (said: string) => yesOrNo(said, "Dominic Varga");

it.each([
  "yes",
  "Yes.",
  "ye",
  "yes pls",
  "Yes, delete him",
  "ok do it",
  "go ahead",
  "I'm sure",
  "delete",
  "remove dominic varga",
  "yes, Dominic and all his sessions",
])("takes %j for a yes", (said) => expect(answers(said)).toBe("yes"));

it.each([
  "no",
  "Nope",
  "keep him",
  "no don't",
  "don’t delete him",
  "cancel",
  "never mind",
  "not sure",
])("takes %j for a no", (said) => expect(answers(said)).toBe("no"));

it.each([
  "yes but wait",
  "delete Ryan",
  "yes, and Ryan too",
  "are you sure?",
  "yes?",
  "what happens to the feedback",
  "no, delete Ryan instead",
  "Dominic",
  "please",
  "",
])("takes %j for neither", (said) => expect(answers(said)).toBeNull());
