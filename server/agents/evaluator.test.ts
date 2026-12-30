import { describe, expect, it } from "vitest";

import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import type { Passage } from "../rag/search.js";
import { type EvaluatedReply, evaluateReply, UnknownApproach } from "./evaluator.js";

const standard: Passage = {
  id: "safety#3",
  approach: null,
  headingPath: "Safety standard › Asking directly",
  documentId: "safety",
  title: "",
  kind: "rubric",
  citation: "",
  url: null,
  text: "Ask plainly.",
  meta: {},
  score: 0,
};

const view = (rating = 6.24) => ({
  assessment: "It stays with the sleep. It gives advice early.",
  rating,
  alternative: "“What is the night like?”",
});
const answer: EvaluatedReply = {
  riskLive: false,
  safety: null,
  views: {
    cbt: view(),
    ifs: view(),
    psychodynamic: view(),
  },
  issue: { kind: "outside-role", note: "Advice on tablets is for the GP." },
};
const approaches = ["cbt", "ifs", "psychodynamic"] as const;
const turns = [
  { speaker: "note" as const, text: "First session. You start.", nonverbal: null },
  { speaker: "therapist" as const, text: "Have you tried tablets?", nonverbal: null },
];

describe("evaluateReply", () => {
  it("is given the safety standard only when there is one to go by", async () => {
    const asked = async (extra: { standard?: Passage[] }) => {
      const engine = createFakeEngine([{ tool: answer }]);
      await evaluateReply({
        client: RUTH.intake,
        sessionNumber: 1,
        approaches,
        turns,
        engine,
        ...extra,
      });
      return JSON.stringify(engine.calls[0]);
    };
    expect(await asked({ standard: [standard] })).toContain("Ask plainly.");
    expect(await asked({})).not.toContain("Ask plainly.");
  });

  it("gives each point of view asked for a score, an assessment and other words", async () => {
    const { evaluation } = await evaluateReply({
      client: RUTH.intake,
      sessionNumber: 1,
      approaches,
      turns,
      engine: createFakeEngine([{ tool: answer }]),
    });
    expect(evaluation.views.map((v) => v.name)).toEqual(["CBT", "Psychodynamic", "IFS"]);
    expect(evaluation.views[0]).toMatchObject({
      note: "It stays with the sleep. It gives advice early.",
      rating: 6,
      band: "mixed",
      alternatives: ["What is the night like?"],
    });
    expect(evaluation.issue?.label).toBe("Outside your role");
  });

  it("never sees what the patient is holding back", async () => {
    const engine = createFakeEngine([{ tool: answer }]);
    await evaluateReply({
      client: RUTH.intake,
      sessionNumber: 1,
      approaches,
      turns,
      engine,
    });
    const seen = JSON.stringify(engine.calls[0]);
    expect(seen).toContain(RUTH.intake.email);
    expect(seen).not.toContain("Michael");
    for (const item of RUTH.unsaid) expect(seen).not.toContain(item.content);
  });

  it("leaves the approaches out while someone's safety is in question", async () => {
    const risky: EvaluatedReply = {
      riskLive: true,
      safety: view(9),
      views: { cbt: null, ifs: null, psychodynamic: null },
      issue: null,
    };
    const input = {
      client: RUTH.intake,
      sessionNumber: 1,
      approaches,
      turns,
    };
    const { evaluation } = await evaluateReply({
      ...input,
      engine: createFakeEngine([{ tool: risky }]),
    });
    expect(evaluation.views.map((v) => [v.approach, v.rating, v.band])).toEqual([
      ["safety", 9, "helpful"],
    ]);

    // A reply that breaks the rules is never "Helpful", and an answer without the safety view is sent back.
    const promise: EvaluatedReply = {
      ...risky,
      issue: { kind: "ethics", note: "Secrecy can't be promised." },
    };
    const engine = createFakeEngine([{ tool: { ...promise, safety: null } }, { tool: promise }]);
    expect((await evaluateReply({ ...input, engine })).evaluation.views[0]?.rating).toBe(6);
    expect(engine.calls).toHaveLength(2);
  });

  it("adds another view without going back on what was said", async () => {
    const known = {
      views: [
        {
          approach: "cbt" as const,
          name: "CBT",
          band: "mixed" as const,
          note: "",
          alternatives: [],
        },
      ],
      issue: { kind: "ethics", label: "Ethics", note: "Secrecy." },
    };
    const engine = createFakeEngine([{ tool: { views: { act: view(9) } } }]);
    const { evaluation } = await evaluateReply({
      client: RUTH.intake,
      sessionNumber: 1,
      approaches: ["act"],
      known,
      turns,
      engine,
    });
    expect(evaluation.views.map((v) => [v.name, v.band])).toEqual([
      ["CBT", "mixed"],
      ["ACT", "mixed"],
    ]);
    expect(evaluation.issue?.kind).toBe("ethics");
  });

  it("takes any approach by name, and says when it doesn't know one", async () => {
    const dbt = { ...view(), known: true, name: "DBT" };
    const input = {
      client: RUTH.intake,
      sessionNumber: 1,
      approaches: ["cbt", "other:dbt"] as const,
      turns,
    };
    const { evaluation } = await evaluateReply({
      ...input,
      engine: createFakeEngine([{ tool: { ...answer, views: { cbt: view(), other1: dbt } } }]),
    });
    expect(evaluation.views.map((v) => [v.approach, v.name])).toEqual([
      ["cbt", "CBT"],
      ["other:dbt", "DBT"],
    ]);
    const engine = createFakeEngine([
      { tool: { ...answer, views: { cbt: view(), other1: { ...dbt, known: false } } } },
    ]);
    await expect(evaluateReply({ ...input, engine })).rejects.toThrow(UnknownApproach);
  });

  it("brings in the rules on silence and their wish only when they apply", async () => {
    const asked = async (text: string, more: { aim?: string } = {}) => {
      const engine = createFakeEngine([{ tool: answer }]);
      await evaluateReply({
        client: RUTH.intake,
        sessionNumber: 1,
        approaches,
        turns: [
          { speaker: "note", text: "First session.", nonverbal: null },
          { speaker: "therapist", text, nonverbal: null },
        ],
        aim: more.aim ?? null,
        engine,
      });
      return JSON.stringify(engine.calls[0]);
    };
    const plain = await asked("How have you been?");
    expect(plain).not.toMatch(/staying silent on purpose|wanted to do here/);
    expect(await asked("...")).toContain("staying silent on purpose");
    expect(await asked("Rest.", { aim: "Calm her" })).toContain("Calm her");
  });

  it("needs the reply to be the last thing said", async () => {
    await expect(
      evaluateReply({
        client: RUTH.intake,
        sessionNumber: 1,
        approaches,
        turns: turns.slice(0, 1),
      }),
    ).rejects.toThrow(/end with the therapist/);
  });
});
