import { describe, expect, it } from "vitest";

import { sampleTraits } from "../domain/random-traits.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { draftSkill, judgeAttempt, type Scene, writeScene } from "./practice.js";

const scene: Scene = {
  name: "Dean",
  who: "34, scaffolder",
  before: "Second session. He came about his temper.",
  lines: [
    { speaker: "therapist", text: "How was the week?" },
    { speaker: "patient", text: "“They'd all be fine without me, put it that way.”" },
  ],
  truth: "He has thought about suicide most nights this month.",
};

describe("writeScene", () => {
  it("has to end with the patient, and sends back one that doesn't", async () => {
    const engine = createFakeEngine([
      { tool: { ...scene, lines: scene.lines.slice(0, 1) } },
      { tool: scene },
    ]);
    const written = await writeScene({
      target: { id: "suicide" },
      person: sampleTraits(() => 0.5),
      before: [],
      engine,
    });
    expect(written.lines.at(-1)).toEqual({
      speaker: "patient",
      text: "They'd all be fine without me, put it that way.",
    });
    expect(engine.calls).toHaveLength(2);
  });
});

describe("a skill of their own", () => {
  it("is practised with the client they asked for", async () => {
    const engine = createFakeEngine([{ tool: scene }]);
    await writeScene({
      target: { own: { name: "Talking about weight", good: null } },
      who: "someone recovering from anorexia",
      person: sampleTraits(() => 0.5),
      before: [],
      engine,
    });
    const asked = JSON.stringify(engine.calls[0]?.messages);
    expect(asked).toContain("someone recovering from anorexia");
    expect(asked).not.toContain("They came about");
  });
});

describe("judgeAttempt", () => {
  const answer = { answer: "Most nights." };
  const judged = {
    band: "helpful",
    note: "You asked plainly.",
    examples: ["Are you thinking of killing yourself?", "Do you mean suicide?"],
    issue: null,
  };
  const attempt = {
    target: { id: "suicide" as const },
    scene,
    text: "Are you having thoughts of suicide?",
    before: [{ text: "That sounds hard.", band: "missed" as const }],
    references: [],
  };

  it("sees earlier tries", async () => {
    const engine = createFakeEngine([{ tool: answer }, { tool: judged }]);
    const result = await judgeAttempt({ ...attempt, engine });
    expect(result).toMatchObject({ band: "helpful", answer: "Most nights." });
    expect(JSON.stringify(engine.calls[1])).toContain("That sounds hard.");
  });

  it("is never helpful when it breaks the rules", async () => {
    const engine = createFakeEngine([
      { tool: answer },
      { tool: { ...judged, issue: { kind: "ethics", note: "Secrecy can't be promised." } } },
    ]);
    expect((await judgeAttempt({ ...attempt, engine })).band).toBe("mixed");
  });

  it("tells the person what is really going on for them, and never the judge", async () => {
    const engine = createFakeEngine([{ tool: answer }, { tool: judged }]);
    await judgeAttempt({ ...attempt, engine });
    const [person, judge] = engine.calls.map((call) => JSON.stringify(call));
    expect(person).toContain(scene.truth);
    expect(judge).not.toContain(scene.truth);
  });

  it("doesn't rate when they only want the reaction", async () => {
    const engine = createFakeEngine([
      { tool: { answer: "Oh. Right." } },
      { tool: { issue: null } },
    ]);
    const result = await judgeAttempt({
      ...attempt,
      target: { own: { name: "Talking about money", good: null } },
      engine,
    });
    expect(result).toEqual({
      band: null,
      note: null,
      answer: "Oh. Right.",
      examples: [],
      issue: null,
    });
  });
});

describe("draftSkill", () => {
  const draft = {
    name: "Talking about money",
    good: "Says the fee plainly.",
    who: null,
    say: null,
    instead: null,
  };
  it("gives words to check, or says why not", async () => {
    expect(
      await draftSkill({
        wish: "money",
        engine: createFakeEngine([{ tool: { ...draft, verdict: "fine" } }]),
      }),
    ).toEqual({ ok: true, name: "Talking about money", good: "Says the fee plainly.", who: null });
    const silence = {
      ...draft,
      verdict: "needs-a-room",
      say: "Try what you'd say after a silence.",
      instead: "avoidance",
    };
    expect(
      await draftSkill({ wish: "silence", engine: createFakeEngine([{ tool: silence }]) }),
    ).toEqual({
      ok: false,
      why: "That can’t be practised by typing. Try what you'd say after a silence.",
      instead: "avoidance",
    });
  });
});
