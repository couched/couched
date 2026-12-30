import { expect, it } from "vitest";

import { modelLimit } from "./model-limit.js";

it("sees when what Couched runs on is used up, and until when", () => {
  expect(modelLimit("You've hit your session limit · resets 4:20pm (UTC)")).toEqual({
    kind: "used-up",
    until: "4:20pm UTC",
  });
  expect(modelLimit("You've hit your weekly limit · resets Dec 24, 3am (Europe/Vilnius)")).toEqual({
    kind: "used-up",
    until: "Dec 24, 3am Europe/Vilnius",
  });
  expect(modelLimit("Claude usage limit reached.")).toEqual({ kind: "used-up", until: null });
  expect(modelLimit("Your credit balance is too low to access the Anthropic API.")).toEqual({
    kind: "used-up",
    until: null,
  });
});

it("doesn't take a busy minute, or anything else, for that", () => {
  expect(modelLimit("429 rate_limit_error: requests per minute")).toEqual({ kind: "busy" });
  expect(modelLimit("fetch failed")).toBeNull();
});
