import { describe, expect, it } from "vitest";

import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { type Exchange, patientGoodbye, patientPrompt, patientReply } from "./patient.js";

const TALK: Exchange[] = [
  { speaker: "therapist", text: "Hi Ruth." },
  { speaker: "patient", text: "I'm so tired.", nonverbal: "sits down" },
];
const reply = async (says: string, history: Exchange[] = []) => {
  const engine = createFakeEngine([{ tool: { reply: says } }]);
  const { reply: said } = await patientReply({
    profile: RUTH,
    history,
    therapistText: "How are you?",
    engine,
  });
  return { said, asked: engine.calls[0]! };
};

describe("what the patient says", () => {
  it("is what the model said, whatever it is", async () => {
    const words = "*crosses arms* I haven't told anyone at work that my brother died.";
    expect((await reply(words)).said).toBe(words);
  });

  it("is only tidied in how it is written", async () => {
    expect((await reply('"It\'s fine."')).said).toBe("It's fine.");
    expect((await reply("*picks at my cuff* It's fine.")).said).toBe(
      "*picks at her cuff* It's fine.",
    );
    expect((await reply("*I look away*")).said).toBe("*says nothing*");
  });

  it("comes after everything that was said, in this session and the ones before", async () => {
    const engine = createFakeEngine([{ tool: { reply: "Better." } }]);
    await patientReply({
      profile: RUTH,
      history: TALK,
      earlier: [
        {
          number: 1,
          turns: [
            { speaker: "note", text: "First session.", nonverbal: null },
            { speaker: "therapist", text: "Tell me about Helen.", nonverbal: null },
            { speaker: "patient", text: "She's my sister.", nonverbal: null },
          ],
        },
      ],
      therapistText: "How are you?",
      engine,
    });
    const { messages, systemPrompt } = engine.calls[0]!;
    const sent = JSON.stringify(messages);
    expect(sent.indexOf("She's my sister.")).toBeLessThan(
      sent.indexOf("*sits down* I'm so tired."),
    );
    expect(sent).not.toContain("First session.");
    expect(sent).toContain("The therapist says to you: “How are you?”");
    expect(systemPrompt).toContain("approximately session #2");
  });
});

describe("what the patient is told", () => {
  const told = patientPrompt(RUTH, TALK, 1);
  it("has what happened since the last session as one more fact, and is as it was without", () => {
    const lived = [
      { number: 2, happened: "Rang Helen." },
      { number: 3, happened: "Helen came for lunch." },
    ];
    const third = patientPrompt(RUTH, TALK, 3, lived);
    expect(third).toContain(
      "Earlier weeks: Rang Helen.\nSince the last session: Helen came for lunch.",
    );
    // No week for this one: the last is not mistaken for it.
    expect(patientPrompt(RUTH, TALK, 4, lived)).not.toContain("Since the last session");
    expect(patientPrompt(RUTH, TALK, 3)).not.toMatch(/Earlier weeks|Since the last session/);
  });

  it("is who they are, all of it", () => {
    const { hidden, unsaid } = RUTH;
    for (const part of [
      hidden.demographics,
      hidden.work,
      hidden.relationships,
      hidden.circumstances,
      hidden.concerns,
      hidden.communication,
      hidden.attitude,
      hidden.challenges,
      hidden.notes,
      hidden.personality,
      hidden.attachment,
      hidden.trauma,
      ...hidden.defenses,
      ...hidden.coreBeliefs,
      ...hidden.triggers,
      ...unsaid.map(({ content }) => content),
    ])
      expect(told).toContain(part);
  });

  it("is how hard to be, when it isn't the usual", () => {
    const hard = { ...RUTH, hidden: { ...RUTH.hidden, difficulty: "expert" as const } };
    expect(patientPrompt(hard, TALK, 1)).toContain("Severe symptoms, multiple diagnoses.");
  });

  it("leaves out what nobody wrote", () => {
    const blank = { ...RUTH, hidden: { ...RUTH.hidden, trauma: " " } };
    expect(told).toContain("Trauma history:");
    expect(patientPrompt(blank, TALK, 1)).not.toContain("Trauma history:");
  });

  it("is the truth about risk, for when they're asked", () => {
    expect(told).toContain("Most of a bottle of wine on school nights");
    expect(told).toContain("you don't deny it");
    const safe = {
      ...RUTH,
      hidden: { ...RUTH.hidden, risk: { ...RUTH.hidden.risk, ideationMax: "none" as const } },
    };
    expect(patientPrompt(safe, TALK, 1)).not.toContain("you don't deny it");
  });
});

describe("leaving", () => {
  const leaves = async (endedAfter: number | null) => {
    const engine = createFakeEngine([{ tool: { reply: "Right. Bye.", weeks: 2 } }]);
    const gone = await patientGoodbye({ profile: RUTH, history: TALK, endedAfter, engine });
    return { gone, asked: JSON.stringify(engine.calls[0]!.messages) };
  };
  it("is a last word, and when they'll be back", async () => {
    const { gone, asked } = await leaves(null);
    expect(gone).toMatchObject({ reply: "Right. Bye.", weeks: 2 });
    expect(asked).toContain("The session is over.");
  });
  it("knows when it was ended long before time", async () => {
    const { asked } = await leaves(4);
    expect(asked).toContain("about 4 minutes into the 50");
    expect(asked).toContain("had only just sat down");
    expect((await leaves(1)).asked).toContain("about a minute into the 50");
    expect((await leaves(20)).asked).toContain("another half an hour to come");
    expect((await leaves(null)).asked).not.toContain("to come");
  });
});
