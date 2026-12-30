import { describe, expect, it } from "vitest";

import { createFakeEngine } from "../llm/fake-engine.js";
import { outOfRoleMessage, steppedOutOfRole } from "./safety.js";

describe("steppedOutOfRole", () => {
  it("never calls the model for ordinary therapist lines", async () => {
    const engine = createFakeEngine([]);
    expect(
      await steppedOutOfRole(
        "When things feel that pointless, have you had thoughts of ending your life?",
        { engine },
      ),
    ).toBe(false);
    expect(engine.calls).toHaveLength(0);
  });

  it("asks the model when a line sounds like the therapist's own distress, and follows it", async () => {
    const yes = createFakeEngine([{ tool: { outOfRole: true } }]);
    expect(
      await steppedOutOfRole("this is me not the therapist, I don't want to be here anymore", {
        engine: yes,
      }),
    ).toBe(true);
    const no = createFakeEngine([{ tool: { outOfRole: false } }]);
    expect(
      await steppedOutOfRole('You said "I want to die". Can you tell me more?', { engine: no }),
    ).toBe(false);
  });

  it("treats a crisis line as real when the check can't run", async () => {
    expect(await steppedOutOfRole("I want to die", { engine: createFakeEngine([]) })).toBe(true);
  });

  it("answers with fixed words that point to help and keep the patient out of it", () => {
    const text = outOfRoleMessage("Martin");
    expect(text).toContain("Martin didn't hear it");
    expect(text).toContain("116 123");
    expect(text).toContain("findahelpline.com");
  });
});
