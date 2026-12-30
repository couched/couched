import { expect, it } from "vitest";

import { costOf } from "../domain/spending.js";
import { engineChoice } from "./engine-choice.js";
import { CLAUDE_MODEL, claudeWith } from "./engine.js";

it("is decided by .env alone", () => {
  expect(engineChoice({ COUCHED_ENGINE: "demo", ANTHROPIC_API_KEY: "a" })).toBe("demo");
  expect(engineChoice({ ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "b" })).toBe("anthropic");
  expect(engineChoice({ OPENAI_API_KEY: "b" })).toBe("openai");
  expect(engineChoice({ COUCHED_ENGINE: "something-else" })).toBeNull();
});

it("runs on the model named here, whoever's key it is, and knows what it costs", () => {
  expect(claudeWith("a-key").defaultModel).toBe(CLAUDE_MODEL);
  const tokens = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
  expect(costOf(CLAUDE_MODEL, tokens)).not.toBeNull();
});
