import { expect, it, vi } from "vitest";

import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine, type ScriptedReply } from "../llm/fake-engine.js";
import { comesBack } from "./coming-back.js";

const asked = async (...script: ScriptedReply[]) => {
  const engine = createFakeEngine(script);
  const comes = await comesBack({
    profile: RUTH,
    session: [
      { speaker: "therapist", text: "You're wasting my time." },
      { speaker: "patient", text: "Right. Thank you. See you next week." },
      { speaker: "note", text: "Ruth leaves." },
    ],
    earlier: [{ number: 1, turns: [{ speaker: "patient", text: "I don't sleep." }] }],
    engine,
  });
  return { comes, engine };
};

it("goes by everything that was said, in this session and before it", async () => {
  const { comes, engine } = await asked({ tool: { why: "Humiliated.", comesBack: false } });
  expect(comes).toBe(false);
  const read = JSON.stringify(engine.calls[0]!.messages);
  expect(read).toContain("You're wasting my time.");
  expect(read).toContain("I don't sleep.");
});

it("has them come back when nobody could be asked", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  expect((await asked({ error: "overloaded" }, { error: "overloaded" })).comes).toBe(true);
});
