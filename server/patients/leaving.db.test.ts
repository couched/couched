/** Patients who have had enough: walking out, not coming back, and taking it back. */
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { goes, notes, patientOf, returns, REVIEW, says, someone } from "../../test/people.js";
import { getDb, schema } from "../db/index.js";
import { createFakeEngine, type ScriptedReply } from "../llm/fake-engine.js";
import { deleteSession, endSession, reopenSession, sendToPatient, takeBack } from "./in-session.js";
import { listPatients } from "./patients.js";
import { getReview } from "./reviews.js";
import { getSession, startSession } from "./sessions.js";

const say = (owner: string, id: string, text: string, ...script: ScriptedReply[]) =>
  sendToPatient(owner, id, text, { engine: createFakeEngine(script) });
const HURT = { trust: 0.02, left: false };

async function inSession() {
  const owner = someone();
  const patientId = await patientOf(owner);
  return { owner, patientId, id: (await startSession(owner, patientId)).id };
}
async function lost() {
  const room = await inSession();
  await say(room.owner, room.id, "Hello.", ...says("Hello."));
  await say(
    room.owner,
    room.id,
    "You're pathetic.",
    ...says("I see.", { ...HURT, left: true }),
    returns(false),
  );
  return room;
}

describe("walking out", () => {
  it("ends the session there and then, and says nothing about the next one", async () => {
    const { owner, id } = await lost();
    const view = await getSession(owner, id);
    expect(view).toMatchObject({ status: "ended", stopped: false });
    expect(view.turns.at(-1)?.text).toBe("Ruth gets up and leaves.");
    expect(JSON.stringify(view)).not.toContain("comesBack");
    await expect(say(owner, id, "Wait!")).rejects.toThrow("has ended");
  });

  it("can be followed by coming back", async () => {
    const { owner, patientId, id } = await inSession();
    await say(owner, id, "Hm.", ...says("Bye.", { ...HURT, left: true }), returns(true));
    expect(await startSession(owner, patientId)).toMatchObject({ number: 2, status: "open" });
  });
});

describe("not coming back", () => {
  it("is found out at the next session, once, and there is never another", async () => {
    const { owner, patientId, id } = await lost();
    expect((await listPatients(owner))[0]).toMatchObject({ stopped: false });
    const next = await startSession(owner, patientId);
    expect(next).toMatchObject({ id, status: "ended", stopped: true });
    expect(next.arrival).toBe("A week later. Ruth doesn’t come, and has stopped therapy.");
    const again = await startSession(owner, patientId);
    expect(again.turns).toEqual(next.turns);
    expect((await listPatients(owner))[0]).toMatchObject({ stopped: true, sessions: 1 });
  });

  it("also happens to someone who was polite to the end", async () => {
    const { owner, patientId, id } = await inSession();
    await say(owner, id, "Is that all?", ...says("I suppose so.", HURT));
    await endSession(owner, id, {
      engine: createFakeEngine([goes("See you next week."), returns(false)]),
    });
    expect(await startSession(owner, patientId)).toMatchObject({ id, stopped: true });
  });

  it("isn't asked after a session that did no harm", async () => {
    const { owner, patientId, id } = await inSession();
    await say(owner, id, "Hey.", ...says("Hiya."));
    await getDb()
      .update(schema.patientSessions)
      .set({ minutes: 40 })
      .where(eq(schema.patientSessions.id, id));
    const engine = createFakeEngine([goes()]);
    await endSession(owner, id, { engine });
    expect(engine.calls).toHaveLength(1);
    expect(await startSession(owner, patientId)).toMatchObject({ number: 2 });
  });

  it("can happen to someone sent away before a word was said", async () => {
    const { owner, patientId, id } = await inSession();
    const engine = createFakeEngine([goes("Oh. Right."), returns(false)]);
    await endSession(owner, id, { engine });
    expect(JSON.stringify(engine.calls[1]?.messages)).toContain("about a minute in");
    const next = await startSession(owner, patientId);
    expect(next).toMatchObject({ id, stopped: true });
    expect((await reopenSession(owner, id)).session).toMatchObject({ status: "open" });
  });

  it("is undone by taking back what cost them, or the whole session", async () => {
    const { owner, patientId, id } = await lost();
    await startSession(owner, patientId);
    const { session } = await takeBack(owner, id, 3);
    expect(session).toMatchObject({ status: "open", stopped: false });
    expect(session.turns.map(({ text }) => text)).toEqual([
      "First session. You start.",
      "Hello.",
      "Hello.",
    ]);
    await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
    expect(await startSession(owner, patientId)).toMatchObject({ number: 2, status: "open" });

    const other = await lost();
    await startSession(other.owner, other.patientId);
    await deleteSession(other.owner, other.id);
    expect(await startSession(other.owner, other.patientId)).toMatchObject({ number: 1 });
  });

  it("gets new feedback, as what came before didn't know", async () => {
    const { owner, patientId, id } = await lost();
    const before = createFakeEngine([REVIEW]);
    await getReview(owner, id, { engine: before });
    expect(before.calls[0]?.systemPrompt).toContain("got up and left in the middle");
    expect(before.calls[0]?.systemPrompt).not.toContain("have stopped therapy");
    await startSession(owner, patientId);
    const after = createFakeEngine([REVIEW]);
    await getReview(owner, id, { engine: after });
    expect(after.calls[0]?.systemPrompt).toContain("have stopped therapy");
    // And that one is kept.
    await getReview(owner, id, { engine: createFakeEngine([]) });
  });
});

describe("reopening a session", () => {
  it("undoes only the ending, and the next one is as if it never ended", async () => {
    const { owner, patientId, id } = await inSession();
    await say(owner, id, "Is that all?", ...says("I suppose so.", HURT));
    const before = await getSession(owner, id);
    await expect(reopenSession(owner, id)).rejects.toThrow("still open");
    await endSession(owner, id, { engine: createFakeEngine([goes(), returns(false)]) });
    expect(await startSession(owner, patientId)).toMatchObject({ stopped: true });

    expect(await reopenSession(owner, id)).toEqual({ text: null, session: before });
    // They are as they were, and whether they come back is decided anew.
    await say(owner, id, "I'm sorry.", ...says("Thank you.", { trust: 0.09 }));
    await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
    expect(await startSession(owner, patientId)).toMatchObject({ number: 2 });
  });

  it("gives back a goodbye that ended it", async () => {
    const { owner, id } = await inSession();
    await say(owner, id, "Hello.", ...says("Hello."));
    await getDb()
      .update(schema.patientSessions)
      .set({ minutes: 50, phase: "closing" })
      .where(eq(schema.patientSessions.id, id));
    await say(owner, id, "Bye, Ruth. See you next week.", goes(), notes());
    const { text, session } = await reopenSession(owner, id);
    expect(text).toBe("Bye, Ruth. See you next week.");
    expect(session.status).toBe("open");
    expect(session.turns.at(-1)?.text).toBe("Hello.");
  });

  it("isn't for someone who walked out, or a session with others after it", async () => {
    const gone = await lost();
    await expect(reopenSession(gone.owner, gone.id)).rejects.toThrow("walked out");

    const { owner, patientId, id } = await inSession();
    await say(owner, id, "Hey.", ...says("Hiya."));
    await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
    const second = await startSession(owner, patientId);
    await expect(reopenSession(owner, id)).rejects.toThrow("Delete the later ones first");
    await deleteSession(owner, second.id);
    expect((await reopenSession(owner, id)).session.status).toBe("open");
  });
});
