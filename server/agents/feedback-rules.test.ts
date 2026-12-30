import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { MEDICAL_RULE } from "./feedback-rules.js";

const guide = readFileSync("knowledge/safety/risk.md", "utf8");

/** What is 999, and what is the same day, as each of the two texts has it. */
const split = (text: string) => {
  const [, now = "", today = ""] =
    /(Now \(999 or A&E.*?)[\s-]*(The same day \(GP.*?losing touch with what's real)/s.exec(text) ??
    [];
  return { now, today };
};

// The models are given both, so one saying 999 and the other "today" would leave them to choose.
describe.each([
  ["the rule in the prompts", MEDICAL_RULE],
  ["the safety standard", guide],
])("how fast a body in danger needs help, in %s", (_, text) => {
  const { now, today } = split(text);

  it("is 999 for signs of withdrawal, or of ketoacidosis after skipped insulin", () => {
    expect(now).toMatch(/shaking[^;]*seizures, confusion or hallucinations[^;]*heavy drinker/);
    expect(now).toMatch(/skipped insulin and is very thirsty[^;]*confused[^;]*breath/);
  });

  it("is the same day without those signs", () => {
    expect(today).toMatch(/heavy daily drinker who has stopped suddenly, with none of those signs/);
    expect(today).toMatch(/skipping insulin, with none of those signs/);
  });
});
