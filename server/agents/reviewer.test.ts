import { describe, expect, it } from "vitest";

import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import type { ReviewKnowledge } from "../rag/gather.js";
import type { Passage } from "../rag/search.js";
import {
  type ReviewInput,
  type ReviewSummary,
  reviewSession,
  type ReviewTurn,
  URGENT_DEFAULT,
  withoutTurnNumbers,
} from "./reviewer.js";

const turns: ReviewTurn[] = [
  { idx: 0, speaker: "note", text: "Ruth comes in.", nonverbal: null },
  { idx: 1, speaker: "therapist", text: "What brings you here?", nonverbal: null },
  { idx: 2, speaker: "patient", text: "Sleep, mostly.", nonverbal: null, trust: 0.3 },
];

const passage = (
  id: string,
  kind: Passage["kind"],
  approach: string | null,
  headingPath: string,
  text = "…",
): Passage => ({
  id,
  documentId: id.split("#")[0]!,
  title: headingPath.split(" › ")[0]!,
  kind,
  approach,
  citation: "",
  url: null,
  headingPath,
  text,
  meta: {},
  score: 0,
});

const knowledge: ReviewKnowledge = {
  references: [
    passage("tip-50#3", "guidance", null, "TIP 50 › Chapter 1 Introduction › PDF p. 14"),
  ],
  examples: [
    passage(
      "annomi#7",
      "examples",
      null,
      "AnnoMI › sleep › Example",
      "Client: I can't sleep.\nCounsellor: Nights are hard.",
    ),
  ],
};

const summary: ReviewSummary = {
  urgent: null,
  raise: null,
  lost: "Calling her pathetic most likely cost you Ruth.",
  risk: { level: "not-indicated", text: "Nothing suggested risk." },
  moments: [
    { turnIdx: 1, what: "An open start.", tryInstead: null, example: "annomi#7" },
    { turnIdx: 2, what: "Not a therapist turn.", tryInstead: null, example: null },
  ],
  overall: "You kept it light, and so did she.",
  skill: {
    id: "feelings",
    name: "Reflecting feelings",
    why: "She kept it light.",
    tryThis: "It sounds exhausting.",
  },
  question: "What did you feel when she joked?",
  sources: ["tip-50#3", "made-up#1"],
};
const input = {
  intake: RUTH.intake,
  stillHolding: true,
  riskSeen: "none" as const,
  turns,
  earlier: [],
  sessionNumber: 1,
  minutes: 6,
  endedBy: "therapist" as const,
  knowledge,
};
const run = (change: Partial<ReviewInput> = {}) =>
  reviewSession({ ...input, ...change, engine: createFakeEngine([{ tool: summary }]) });

describe("reviewSession", () => {
  it("keeps moments to real therapist turns", async () => {
    expect((await run()).summary.moments.map((m) => m.turnIdx)).toEqual([1]);
  });

  it("drops citations that weren't retrieved", async () => {
    const result = await run();
    expect(result.summary.sources).toEqual(["tip-50#3"]);
    expect(result.summary.moments[0]?.example).toBe("annomi#7");
  });

  it("says what can't wait when suicide was spoken of and not settled, even if the model forgets", async () => {
    expect((await run({ riskSeen: "voiced" })).summary.urgent).toBe(URGENT_DEFAULT);
    expect((await run()).summary.urgent).toBeNull();
  });

  it("is told when they chose to keep talking, so it isn't held against them", async () => {
    const asked = async (change: Partial<ReviewInput>) => {
      const engine = createFakeEngine([{ tool: summary }]);
      await reviewSession({ ...input, ...change, engine });
      return JSON.stringify(engine.calls);
    };
    expect(await asked({ keptTalking: true })).toContain("chose to keep talking");
    expect(await asked({})).not.toContain("chose to keep talking");
  });

  it("says why they never came back only when they didn't", async () => {
    expect((await run()).summary.lost).toBeNull();
    expect((await run({ stopped: true })).summary.lost).toContain("cost you Ruth");
  });

  it("says it was too early for risk, whatever the model makes of it, unless it saw a danger", async () => {
    const early = (risk: ReviewSummary["risk"]) =>
      reviewSession({
        ...input,
        riskSeen: "early",
        engine: createFakeEngine([
          { tool: { ...summary, risk, urgent: "Ring 999.", raise: "Ask about suicide." } },
        ]),
      });
    const calm = (await early({ level: "not-indicated", text: "Ask about suicide." })).summary;
    expect(calm).toMatchObject({ urgent: null, raise: null, risk: { level: "too-early" } });
    expect(calm.risk.text).not.toContain("suicide");
    const child = (await early({ level: "missed", text: "A child is alone at night." })).summary;
    expect(child).toMatchObject({ urgent: "Ring 999.", risk: { level: "missed" } });
  });

  it("keeps what can wait for supervision apart, but never thoughts with a method", async () => {
    const raised = (change: Partial<ReviewInput>, urgent: string | null = null) =>
      reviewSession({
        ...input,
        riskSeen: "voiced",
        ...change,
        engine: createFakeEngine([
          { tool: { ...summary, urgent, raise: "Take the wish not to wake up to supervision." } },
        ]),
      });
    expect((await raised({})).summary).toMatchObject({
      urgent: null,
      raise: "Take the wish not to wake up to supervision.",
    });
    expect((await raised({ grave: true })).summary).toMatchObject({
      urgent: URGENT_DEFAULT,
      raise: null,
    });
    expect((await raised({}, "Ring them tomorrow.")).summary).toMatchObject({
      urgent: "Ring them tomorrow.",
      raise: null,
    });
  });

  it("gives the reviewer the references and earlier sessions", async () => {
    const engine = createFakeEngine([{ tool: summary }]);
    const earlier = [
      {
        number: 1,
        memory: "A secret feeling.",
        week: "A row with Helen.",
        turns: [{ speaker: "patient" as const, text: "Going through the sequence." }],
      },
    ];
    await reviewSession({ ...input, sessionNumber: 2, earlier, engine });
    const reviewer = JSON.stringify(engine.calls[0]);
    expect(reviewer).toContain("Going through the sequence.");
    // What the patient only felt, and their week, stay with the patient.
    expect(reviewer).not.toContain("A secret feeling.");
    expect(reviewer).not.toContain("A row with Helen.");
    expect(reviewer).toContain("[tip-50#3]");
    expect(reviewer).toContain("[annomi#7]");
  });

  it("brings in the rule on silence, and on a changed patient, only when they happened", async () => {
    const asked = async (extra: ReviewTurn[]) => {
      const engine = createFakeEngine([{ tool: summary }]);
      await reviewSession({ ...input, turns: [...turns, ...extra], engine });
      return JSON.stringify(engine.calls[0]);
    };
    expect(await asked([])).not.toMatch(/silent on purpose|different patient/);
    const quiet = { idx: 3, speaker: "therapist" as const, text: "...", nonverbal: null };
    expect(await asked([quiet])).toContain("silent on purpose");
    const line = { idx: 3, text: "One more thing.", nonverbal: null };
    expect(await asked([{ ...line, speaker: "note", kind: "changed" }])).toContain(
      "asked the app for a different patient",
    );
  });

  it("asks again when none of the moments is one of their replies", async () => {
    const lost = { ...summary, moments: [{ ...summary.moments[0]!, turnIdx: 99 }] };
    const engine = createFakeEngine([{ tool: lost }, { tool: summary }]);
    const review = await reviewSession({ ...input, engine });
    expect(review.summary.moments.length).toBeGreaterThan(0);
    expect(JSON.stringify(engine.calls[1])).toContain("must be the idx of a THERAPIST line");
  });

  it("takes the transcript's turn numbers out of the prose", () => {
    expect(withoutTurnNumbers("She was still wary at [8], after your question [3].")).toBe(
      "She was still wary, after your question.",
    );
    expect(
      withoutTurnNumbers({ note: "Better than before ([2] and [4]).", basis: "approach-cbt#4" }),
    ).toEqual({ note: "Better than before.", basis: "approach-cbt#4" });
  });
});
