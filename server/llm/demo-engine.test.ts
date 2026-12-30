import { describe, expect, it } from "vitest";

import { coachTurn } from "../agents/coach.js";
import { createFromDescription } from "../agents/creator.js";
import { evaluateReply } from "../agents/evaluator.js";
import { draftSkill, judgeAttempt, writeScene } from "../agents/practice.js";
import { reviewSession } from "../agents/reviewer.js";
import { sampleTraits } from "../domain/random-traits.js";
import { RUTH } from "../domain/ready-made.js";
import { createDemoEngine } from "./demo-engine.js";

const engine = createDemoEngine();
const none = { references: [], examples: [] };

describe("the demo engine", () => {
  it("answers every job there is", async () => {
    const agents = import.meta.glob<string>(["../agents/*.ts", "!../agents/*.test.ts"], {
      query: "?raw",
      import: "default",
      eager: true,
    });
    const wanted = Object.values(agents).flatMap((code) =>
      [...code.matchAll(/(?:resultDescription: |ask\(\s*\w+,\s*)"([^"]+)"/g)].map(
        (found) => found[1]!,
      ),
    );
    expect(wanted.length).toBeGreaterThan(10);
    for (const description of wanted) {
      expect(await ask(description), description).toBeTruthy();
    }
  });

  it("makes someone up", async () => {
    expect((await createFromDescription("a tired teacher", { engine })).profile.intake.name).toBe(
      RUTH.intake.name,
    );
  });

  it("evaluates a reply through the approaches asked for", async () => {
    const { evaluation } = await evaluateReply({
      client: RUTH.intake,
      sessionNumber: 1,
      turns: [{ speaker: "therapist", text: "Hi.", nonverbal: null }],
      approaches: ["cbt", "other:DBT"],
      engine,
    });
    expect(evaluation.views.map((view) => view.approach)).toEqual(["cbt", "other:DBT"]);
  });

  it("writes feedback about something they really said", async () => {
    const turns = [
      { idx: 0, speaker: "note" as const, text: "Ruth came in.", nonverbal: null },
      { idx: 1, speaker: "therapist" as const, text: "Hi Ruth.", nonverbal: null },
      { idx: 2, speaker: "patient" as const, text: "Hello.", nonverbal: null },
    ];
    const { summary } = await reviewSession({
      intake: RUTH.intake,
      stillHolding: true,
      riskSeen: "none",
      turns,
      earlier: [],
      sessionNumber: 2,
      minutes: 5,
      endedBy: "therapist",
      knowledge: none,
      engine,
    });
    expect(summary.moments.map((moment) => moment.turnIdx)).toEqual([1]);
  });

  it("sets up a scene and judges a reply to it", async () => {
    const target = { id: "feelings" as const };
    const scene = await writeScene({ target, person: sampleTraits(), before: [], engine });
    const judged = await judgeAttempt({
      target,
      scene,
      text: "It sounds exhausting.",
      before: [],
      references: [],
      engine,
    });
    expect(judged.band).toBe("helpful");
    expect(await draftSkill({ wish: "saying the fee", engine })).toMatchObject({ ok: true });
  });

  it("answers as the Coach", async () => {
    const { turn } = await coachTurn({
      message: "How does this work?",
      history: [],
      patients: [],
      room: null,
      scene: null,
      awaitingDescription: false,
      references: [],
      engine,
    });
    expect(turn.reply).not.toBe("");
  });
});

async function ask(description: string) {
  for await (const event of engine.stream({
    tools: [{ name: "respond", description, inputSchema: {} }],
    messages: [],
    systemPrompt: "",
  } as never))
    if (event.type === "tool-call") return event.input;
  return null;
}
