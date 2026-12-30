import { expect, it } from "vitest";

import { RUTH } from "./ready-made.js";
import { whatChanged } from "./what-changed.js";

it("finds nothing in someone who is as they were, or whose lists are only in another order", () => {
  const turned = structuredClone(RUTH);
  turned.hidden.defenses.reverse();
  expect(whatChanged(RUTH, turned)).toEqual([]);
  expect(whatChanged(RUTH, structuredClone(RUTH))).toEqual([]);
});

it("gives the sentences that went and came, among the ones that stayed", () => {
  const before = structuredClone(RUTH);
  before.hidden.personality = "Capable and proud. Polite.";
  const after = structuredClone(before);
  after.hidden.personality = "Capable and proud. Gives one-word answers.";
  after.hidden.defenses = [...before.hidden.defenses, "withdrawal"];
  after.intake.age = 21;
  expect(whatChanged(before, after)).toEqual([
    {
      part: "age",
      lines: [
        { is: "gone", text: String(RUTH.intake.age) },
        { is: "new", text: "21" },
      ],
    },
    {
      part: "personality",
      lines: [
        { is: "same", text: "Capable and proud." },
        { is: "gone", text: "Polite." },
        { is: "new", text: "Gives one-word answers." },
      ],
    },
    {
      part: "defences",
      lines: [
        ...before.hidden.defenses.map((text) => ({ is: "same", text })),
        { is: "new", text: "withdrawal" },
      ],
    },
  ]);
});

it("doesn't take a question inside a sentence for its end", () => {
  const after = structuredClone(RUTH);
  after.hidden.notes = "Says 'Why do you ask?' and goes quiet. Hums.";
  const { lines } = whatChanged(RUTH, after)[0]!;
  expect(lines.filter(({ is }) => is === "new").map(({ text }) => text)).toEqual([
    "Says 'Why do you ask?' and goes quiet.",
    "Hums.",
  ]);
});

it("sees what they hold back, and risk, too", () => {
  const after = structuredClone(RUTH);
  after.unsaid = after.unsaid.slice(1);
  after.hidden.risk.ideationMax = "none";
  after.hidden.risk.harmToOthers = true;
  expect(whatChanged(RUTH, after).map(({ part }) => part)).toEqual([
    "deeper",
    "suicide",
    "otherRisk",
  ]);
});
