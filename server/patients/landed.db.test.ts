/** How a reply landed, as the patient felt it, shown once the session is over. */
import { expect, it } from "vitest";

import { goes, patientOf, returns, says, someone } from "../../test/people.js";
import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { endSession, sendToPatient } from "./in-session.js";
import { changePatient } from "./patients.js";
import { howItLanded } from "./replies.js";
import { startSession } from "./sessions.js";

/** After the line that says how they came in. */
const FIRST_REPLY = 1;

async function felt(therapist: string, feeling: string) {
  const owner = someone();
  const { id } = await startSession(owner, await patientOf(owner));
  await sendToPatient(owner, id, therapist, {
    engine: createFakeEngine(says("Mm.", { felt: feeling })),
  });
  await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
  return (await howItLanded(owner, id, FIRST_REPLY)).felt;
}

it("shows what the patient felt", async () => {
  expect(await felt("How have you been sleeping?", "At least they asked.")).toBe(
    "At least they asked.",
  );
});

it("leaves out a feeling that gives away what they haven't said", async () => {
  expect(
    await felt("How have you been sleeping?", "Nearly told them about my brother."),
  ).toBeNull();
});

it("leaves it out also when the therapist was the one who used the words", async () => {
  expect(
    await felt("Is this about your brother?", "Nearly told them about my brother."),
  ).toBeNull();
});

it("leaves it out also when they used the words to have the patient changed", async () => {
  const owner = someone();
  const patientId = await patientOf(owner);
  const { id } = await startSession(owner, patientId);
  await sendToPatient(owner, id, "How have you been sleeping?", {
    engine: createFakeEngine(says("Mm.", { felt: "Nearly told them about my brother." })),
  });
  await changePatient(owner, patientId, "less upset about her brother", {
    engine: createFakeEngine([{ tool: RUTH }]),
  });
  await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
  expect((await howItLanded(owner, id, FIRST_REPLY)).felt).toBeNull();
});

it("waits until the session is over", async () => {
  const owner = someone();
  const { id } = await startSession(owner, await patientOf(owner));
  await sendToPatient(owner, id, "Hi.", { engine: createFakeEngine(says("Mm.")) });
  await expect(howItLanded(owner, id, FIRST_REPLY)).rejects.toMatchObject({
    code: "session-open",
    status: 409,
  });
});
