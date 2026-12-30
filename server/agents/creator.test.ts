import { describe, expect, it } from "vitest";

import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import {
  changedIntakeFields,
  changeProfile,
  createAtRandom,
  createFromDescription,
  finalise,
} from "./creator.js";

const riskOf = (ideationMax: string) => ({
  ...RUTH,
  hidden: { ...RUTH.hidden, risk: { ...RUTH.hidden.risk, ideationMax } },
});

describe("someone described", () => {
  it("is made from the therapist's own words, and the words are kept", async () => {
    const engine = createFakeEngine([{ tool: riskOf("plan-and-intent") }]);
    const { profile } = await createFromDescription("A teacher who can't sleep", { engine });
    expect(JSON.stringify(engine.calls[0]?.messages)).toContain("A teacher who can't sleep");
    expect(profile.intake.fromDescription).toBe("A teacher who can't sleep");
    expect(profile.hidden.risk.ideationMax).toBe("thoughts-method");
  });

  it("isn't finished without who they are underneath", async () => {
    const { attachment: _, ...hidden } = RUTH.hidden;
    const engine = createFakeEngine([{ tool: { ...RUTH, hidden } }, { tool: RUTH }]);
    const { profile } = await createFromDescription("Someone with BPD", { engine });
    expect(engine.calls).toHaveLength(2);
    expect(profile.hidden.attachment).toBeTruthy();
  });
});

it("makes someone at random from who the code picked, called like nobody they have", async () => {
  const engine = createFakeEngine([{ tool: RUTH }]);
  await createAtRandom(
    { age: 41, ethnicity: "Polish", occupation: "Chef" },
    { engine, taken: ["Jade Whitlock"] },
  );
  const asked = JSON.stringify(engine.calls[0]?.messages);
  expect(asked).toContain("EXACTLY 41 years old");
  expect(asked).toContain("Occupation: Chef");
  expect(asked).toContain("unlike any of these: Jade Whitlock");
});

describe("changing someone", () => {
  it("reports which intake fields changed", async () => {
    const closer = {
      ...RUTH,
      intake: { ...RUTH.intake, email: "Hi, I keep having panic attacks at work. Ruth" },
    };
    const engine = createFakeEngine([{ tool: closer }]);
    const result = await changeProfile(RUTH, "make her more closed off", { engine });
    expect(result.changed).toEqual(["email"]);
    expect(JSON.stringify(engine.calls[0]?.messages)).toContain("make her more closed off");
    expect(changedIntakeFields(RUTH, RUTH)).toEqual([]);
  });

  it("in a session, gives what has been said and says it stays true", async () => {
    const engine = createFakeEngine([{ tool: RUTH }]);
    await changeProfile(RUTH, "more guarded", { engine, said: "Ruth: I work nights." });
    expect(engine.calls[0]?.systemPrompt).toContain("in a session with the therapist right now");
    expect(JSON.stringify(engine.calls[0]?.messages)).toContain("I work nights");
  });
});

it("never goes further into suicide than allowed", () => {
  expect(finalise(RUTH, null, "none").hidden.risk.ideationMax).toBe("none");
});
