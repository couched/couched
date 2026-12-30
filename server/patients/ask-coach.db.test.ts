/**
 * What the Coach is shown when asked about a session: what was said in the room
 * and the feedback they asked for. Never what the patient is holding back.
 */
import { expect, it, vi } from "vitest";

import { goes, patientOf, returns, REVIEW, says, slowEngine, someone } from "../../test/people.js";
import type { CoachTurn } from "../agents/coach.js";
import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { askCoach, type CoachQuestion } from "./ask-coach.js";
import { coachNotesAt, deleteCoachChat, getCoachChat } from "./coach-notes.js";
import { deleteSession, endSession, sendToPatient } from "./in-session.js";
import { evaluateReply } from "./replies.js";
import { getReview } from "./reviews.js";
import { startSession } from "./sessions.js";

// No search model in tests: nothing is in the knowledge base anyway.
vi.mock("../rag/embed.js", () => ({
  embedQuery: async () => Array.from({ length: 384 }, () => 0),
  toVector: (numbers: number[]) => `[${numbers.join(",")}]`,
}));

const answers = (reply: string): { tool: CoachTurn } => ({
  tool: {
    reply,
    action: "none",
    description: null,
    patientId: null,
    change: null,
    skill: null,
    sources: [],
  },
});
const question = (more: Partial<CoachQuestion>): CoachQuestion => ({
  message: "How am I doing?",
  history: [],
  about: null,
  awaitingDescription: false,
  sessionId: null,
  sceneId: null,
  chatId: null,
  ...more,
});
/** Everything about Ruth the therapist hasn't been told. */
const HIDDEN = [
  ...RUTH.unsaid.map(({ content }) => content),
  RUTH.hidden.circumstances,
  RUTH.hidden.facts.drinking,
  ...RUTH.hidden.coreBeliefs,
];

async function inSession() {
  const owner = someone();
  const { id } = await startSession(owner, await patientOf(owner));
  await sendToPatient(owner, id, "Hi Ruth. What brings you?", {
    engine: createFakeEngine(says("Sleep, mostly.")),
  });
  await evaluateReply(
    owner,
    id,
    1,
    ["cbt"],
    {},
    {
      engine: createFakeEngine([
        {
          tool: {
            riskLive: false,
            safety: null,
            views: {
              cbt: {
                assessment: "An open start.",
                rating: 8,
                alternative: "Where shall we start?",
              },
            },
            issue: null,
          },
        },
      ]),
    },
  );
  return { owner, id };
}

it("in a session, sees what was said and the feedback asked for, and nothing hidden", async () => {
  const { owner, id } = await inSession();
  const engine = createFakeEngine([answers("Stay with the sleep.")]);
  const answer = await askCoach(owner, question({ sessionId: id }), { engine });
  const shown = JSON.stringify(engine.calls[0]);
  expect(shown).toContain("You: Hi Ruth. What brings you?");
  expect(shown).toContain("Ruth: Sleep, mostly.");
  expect(shown).toContain("An open start.");
  expect(HIDDEN.filter((secret) => shown.includes(secret))).toEqual([]);
  // What the therapist has read themselves, it has too.
  expect(shown).toContain(RUTH.intake.email);
  expect(answer.chatId).toBeNull();
  expect((await coachNotesAt(owner, { sessionId: id })).map(({ answer: said }) => said)).toEqual([
    "Stay with the sleep.",
  ]);
});

it("after a session, sees the feedback on it, and nothing hidden", async () => {
  const { owner, id } = await inSession();
  await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
  await getReview(owner, id, { engine: createFakeEngine([REVIEW]) });
  const engine = createFakeEngine([answers("Look at the start.")]);
  await askCoach(owner, question({ sessionId: id }), { engine });
  const shown = JSON.stringify(engine.calls[0]);
  expect(shown).toContain(REVIEW.tool.overall);
  expect(HIDDEN.filter((secret) => shown.includes(secret))).toEqual([]);
  // What the therapist has read themselves, it has too.
  expect(shown).toContain(RUTH.intake.email);
});

it("at home, keeps the answer in a chat of its own", async () => {
  const owner = someone();
  const answer = await askCoach(owner, question({ message: "What is reflecting?" }), {
    engine: createFakeEngine([answers("Saying back what you heard.")]),
  });
  expect(answer.chatId).toBeTruthy();
  expect(await getCoachChat(owner, answer.chatId!)).toMatchObject([
    { question: "What is reflecting?", answer: "Saying back what you heard." },
  ]);
  await expect(getCoachChat(someone(), answer.chatId!)).rejects.toMatchObject({
    code: "not-found",
  });
});

it("doesn't bring back a chat that was deleted while the Coach was thinking", async () => {
  const owner = someone();
  const { chatId } = await askCoach(owner, question({}), {
    engine: createFakeEngine([answers("One.")]),
  });
  const { engine, asked, answer } = slowEngine([answers("Two.")]);
  const late = askCoach(owner, question({ chatId }), { engine });
  await asked;
  await deleteCoachChat(owner, chatId!);
  answer();
  expect(await late).toMatchObject({ reply: "Two.", chatId: null });
  await expect(getCoachChat(owner, chatId!)).rejects.toMatchObject({ code: "not-found" });
});

it("still answers when the session it was about has been deleted meanwhile", async () => {
  const owner = someone();
  const { id } = await startSession(owner, await patientOf(owner));
  const { engine, asked, answer } = slowEngine([answers("Late.")]);
  const late = askCoach(owner, question({ sessionId: id }), { engine });
  await asked;
  await deleteSession(owner, id);
  answer();
  expect(await late).toMatchObject({ reply: "Late." });
});
