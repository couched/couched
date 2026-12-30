import { eq } from "drizzle-orm";
import { expect, it } from "vitest";

import { goes, patientOf, returns, REVIEW, says, slowEngine, someone } from "../../test/people.js";
import { getDb, schema } from "../db/index.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { movedOn } from "./errors.js";
import { endSession, sendToPatient, takeBack } from "./in-session.js";
import { getReview } from "./reviews.js";
import { startSession } from "./sessions.js";

/** After the line that says how they came in. */
const FIRST_REPLY = 1;

async function ended() {
  const owner = someone();
  const { id } = await startSession(owner, await patientOf(owner));
  await sendToPatient(owner, id, "Hi Ruth.", { engine: createFakeEngine(says("Hello.")) });
  await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
  return { owner, id };
}
const kept = (sessionId: string) =>
  getDb()
    .select()
    .from(schema.sessionReviews)
    .where(eq(schema.sessionReviews.sessionId, sessionId));

it("is written once, then kept", async () => {
  const { owner, id } = await ended();
  const engine = createFakeEngine([REVIEW]);
  const first = await getReview(owner, id, { engine });
  const again = await getReview(owner, id, { engine });
  expect(again.stored).toEqual(first.stored);
  expect(engine.calls).toHaveLength(1);
});

it("doesn't bring up suicide after a reply or two that had nothing to do with it", async () => {
  const { owner, id } = await ended();
  const engine = createFakeEngine([REVIEW]);
  const { stored } = await getReview(owner, id, { engine });
  expect(stored.summary).toMatchObject({ urgent: null, risk: { level: "too-early" }, lost: null });
  expect(engine.calls[0]?.systemPrompt).toContain("too early to tell");
});

it("waits for the end of the session", async () => {
  const owner = someone();
  const { id } = await startSession(owner, await patientOf(owner));
  await expect(getReview(owner, id, { engine: createFakeEngine([]) })).rejects.toMatchObject({
    code: "session-open",
  });
});

it("isn't kept when a reply was taken back while it was being written", async () => {
  const { owner, id } = await ended();
  const { engine, asked, answer } = slowEngine([REVIEW]);
  const review = getReview(owner, id, { engine });
  await asked;
  await takeBack(owner, id, FIRST_REPLY);
  answer();
  await expect(review).rejects.toEqual(movedOn());
  expect(await kept(id)).toEqual([]);
});

it("goes when the session is taken back into", async () => {
  const { owner, id } = await ended();
  await getReview(owner, id, { engine: createFakeEngine([REVIEW]) });
  await takeBack(owner, id, FIRST_REPLY);
  expect(await kept(id)).toEqual([]);
});
