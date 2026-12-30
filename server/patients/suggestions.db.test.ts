/** "What could I say?": what it is shown, what is kept, and when there's nothing to answer. */
import { expect, it } from "vitest";

import { goes, patientOf, returns, says, slowEngine, someone } from "../../test/people.js";
import type { Suggested } from "../agents/suggester.js";
import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { endSession, sendToPatient, takeBack } from "./in-session.js";
import { getSession, startSession } from "./sessions.js";
import { suggest } from "./suggestions.js";

const line = (response: string) => ({ response, rationale: "It leaves room." });
const FIVE: { tool: Suggested } = {
  tool: {
    cbt: line("What happens at three?"),
    dbt: line("No wonder you're tired."),
    personCentred: line("Sleep, mostly."),
    psychodynamic: line("Mostly?"),
    general: line("Tell me about the nights."),
  },
};

async function begun() {
  const owner = someone();
  const { id } = await startSession(owner, await patientOf(owner));
  return { owner, id };
}
const ruthSpeaks = (owner: string, id: string) =>
  sendToPatient(owner, id, "Hi Ruth.", { engine: createFakeEngine(says("Sleep, mostly.")) });

it("answers the patient's last words, from nothing hidden, and keeps it with the session", async () => {
  const { owner, id } = await begun();
  await ruthSpeaks(owner, id);
  const engine = createFakeEngine([FIVE]);
  const suggested = await suggest(owner, id, { engine });
  expect(suggested.to).toBe("Sleep, mostly.");
  expect(suggested.suggestions).toHaveLength(5);

  const shown = JSON.stringify(engine.calls[0]);
  expect(shown).toContain('Patient: \\"Sleep, mostly.\\"');
  const hidden = [
    ...RUTH.unsaid.map(({ content }) => content),
    RUTH.hidden.circumstances,
    RUTH.hidden.facts.drinking,
    ...RUTH.hidden.coreBeliefs,
  ];
  expect(hidden.filter((secret) => shown.includes(secret))).toEqual([]);

  const session = await getSession(owner, id);
  expect(session.coachNotes).toMatchObject([{ question: "What could I say?", suggested }]);
  expect(session.coachNotes[0]?.answer).toContain("CBT: “What happens at three?”");
  // Nothing was said to Ruth.
  expect(session.turns.at(-1)?.text).toBe("Sleep, mostly.");
});

it("knows what was said in earlier sessions", async () => {
  const { owner, id } = await begun();
  await ruthSpeaks(owner, id);
  await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
  const { patientId } = await getSession(owner, id);
  const next = await startSession(owner, patientId);
  await sendToPatient(owner, next.id, "And this week?", {
    engine: createFakeEngine(says("The same.")),
  });
  const engine = createFakeEngine([FIVE]);
  expect((await suggest(owner, next.id, { engine })).to).toBe("The same.");
  expect(JSON.stringify(engine.calls[0])).toContain("Sleep, mostly.");
});

it("isn't kept for words that were taken back meanwhile", async () => {
  const { owner, id } = await begun();
  await ruthSpeaks(owner, id);
  const { engine, asked, answer } = slowEngine([FIVE]);
  const late = suggest(owner, id, { engine });
  await asked;
  await takeBack(owner, id, 1);
  answer();
  await expect(late).rejects.toMatchObject({ status: 409 });
  expect((await getSession(owner, id)).coachNotes).toEqual([]);
});

it("has nothing to answer before they've spoken, or once the session is over", async () => {
  const { owner, id } = await begun();
  const engine = createFakeEngine([]);
  await expect(suggest(owner, id, { engine })).rejects.toMatchObject({ code: "not-a-reply" });
  await ruthSpeaks(owner, id);
  await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
  await expect(suggest(owner, id, { engine })).rejects.toMatchObject({ code: "session-ended" });
});
