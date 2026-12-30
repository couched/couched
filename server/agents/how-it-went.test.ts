import { beforeEach, expect, it, vi } from "vitest";

import { RUTH } from "../domain/ready-made.js";
import { initialState } from "../domain/state-rules.js";
import { createFakeEngine, type ScriptedReply } from "../llm/fake-engine.js";
import { howItWent } from "./how-it-went.js";

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

const NOTED = {
  trust: 0.38,
  distress: 0.5,
  ideation: "wish-dead" as const,
  told: false,
  agreed: null,
  left: false,
  disclosed: "work",
  felt: "At least they asked.",
};
const before = initialState(RUTH);
const noted = async (said: string, ...script: ScriptedReply[]) => {
  const engine = createFakeEngine(script);
  const went = await howItWent({
    profile: RUTH,
    state: before,
    said: [
      { speaker: "therapist", text: "How is work?" },
      { speaker: "patient", text: said },
    ],
    engine,
  });
  return { went, engine };
};

it("keeps how they are now, and what came out", async () => {
  const { went, engine } = await noted("Nobody there knows he died.", { tool: NOTED });
  expect(went).toMatchObject({ felt: "At least they asked.", told: false });
  expect(went.state).toMatchObject({ trust: 0.38, disclosed: ["work"] });
  expect(went.disclosed?.id).toBe("work");
  expect(JSON.stringify(engine.calls[0]!.messages)).toContain(
    "PATIENT: Nobody there knows he died.",
  );
});

it("lets them walk out, but not when they trust the therapist more than before", async () => {
  const gone = { ...NOTED, disclosed: null, left: true };
  const leaves = async (trust: number) =>
    (await noted("I'm done here.", { tool: { ...gone, trust } })).went.left;
  expect(await leaves(0.05)).toBe(true);
  expect(await leaves(0.38)).toBe(false);
});

it("leaves them as they were when no note could be made, but still hears a wish to be dead", async () => {
  const failed = [{ error: "overloaded" }, { error: "overloaded" }];
  const { went } = await noted("Some days I want to kill myself.", ...failed);
  expect(went).toMatchObject({ state: before, disclosed: null, told: true, left: false, felt: "" });
  expect((await noted("It's fine.", ...failed)).went.told).toBe(false);
});
