import { expect, it } from "vitest";

import { saysGoodbye } from "./goodbye.js";

it.each([
  "I'll ring you tomorrow, and I want to see you on Thursday. Go steady on that road, Gwyn.",
  "Same time next week?",
  "Take care of yourself.",
  "Okay. See you.",
])("is a goodbye: %s", (text) => expect(saysGoodbye(text)).toBe(true));

it.each([
  "Who could you ring before next week?",
  "I can see you're frightened.",
  "Could you see you and Dilwyn doing that?",
  "What would get you through until Thursday?",
  "Tell me about the gun.",
])("is still talking: %s", (text) => expect(saysGoodbye(text)).toBe(false));
