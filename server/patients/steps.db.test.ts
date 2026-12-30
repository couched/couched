/** How a session goes on and ends: early, on time, or a little after it. */
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { goes, notes, patientOf, returns, says, someone } from "../../test/people.js";
import { getDb, schema } from "../db/index.js";
import { createFakeEngine, type ScriptedReply } from "../llm/fake-engine.js";
import { endSession, keepTalking, reopenSession, sendToPatient, takeBack } from "./in-session.js";
import { howItLanded } from "./replies.js";
import { getSession, startSession } from "./sessions.js";

const say = (owner: string, id: string, text: string, ...script: ScriptedReply[]) =>
  sendToPatient(owner, id, text, { engine: createFakeEngine(script) });
const wordsIn = async (owner: string, id: string) =>
  (await getSession(owner, id)).turns.map(({ text }) => text);
const setSession = (id: string, now: { minutes: number; phase?: "closing" }) =>
  getDb().update(schema.patientSessions).set(now).where(eq(schema.patientSessions.id, id));

async function inSession() {
  const owner = someone();
  const patientId = await patientOf(owner);
  return { owner, patientId, id: (await startSession(owner, patientId)).id };
}

describe("ending it", () => {
  it("early: they are told how long they had, and the room says so", async () => {
    const { owner, id } = await inSession();
    await say(owner, id, "Hey.", ...says("Hiya."));
    const engine = createFakeEngine([goes("Is that it?"), returns(true)]);
    await endSession(owner, id, { engine });
    expect(JSON.stringify(engine.calls[0]?.messages)).toContain("about 4 minutes into the 50");
    expect((await wordsIn(owner, id)).slice(-3)).toEqual([
      "You end the session about 4 minutes in. Ruth looks at you.",
      "Is that it?",
      "Ruth leaves.",
    ]);
  });

  it("with a last word: they answer that, and it counts like any other", async () => {
    const { owner, patientId, id } = await inSession();
    await say(owner, id, "Hey.", ...says("Hiya."));
    const engine = createFakeEngine([
      goes("Right."),
      notes({ trust: 0.01, felt: "Charming." }),
      returns(false),
    ]);
    const step = await endSession(owner, id, { words: "You bore me. Bye.", engine });
    expect(step).toMatchObject({ phase: "ended", therapistIdx: 3 });
    const asked = JSON.stringify(engine.calls[0]?.messages);
    expect(asked).toContain("You bore me. Bye.");
    expect(asked).toContain("about 4 minutes into the 50");
    expect((await wordsIn(owner, id)).slice(-4)).toEqual([
      "You bore me. Bye.",
      "You end the session about 4 minutes in. Ruth looks at you.",
      "Right.",
      "Ruth leaves.",
    ]);
    expect(await howItLanded(owner, id, 3)).toMatchObject({
      moved: "pulled-back",
      felt: "Charming.",
    });
    expect(await startSession(owner, patientId)).toMatchObject({ stopped: true });
    // Reopened, the last word goes back in the box.
    expect(await reopenSession(owner, id)).toMatchObject({ text: "You bore me. Bye." });
    expect((await wordsIn(owner, id)).at(-1)).toBe("Hiya.");
  });

  it("near the end: it is just over, and they go", async () => {
    const { owner, id } = await inSession();
    await say(owner, id, "Hey.", ...says("Hiya."));
    await setSession(id, { minutes: 46 });
    const engine = createFakeEngine([goes(), returns(true)]);
    await endSession(owner, id, { engine });
    expect(JSON.stringify(engine.calls[0]?.messages)).toContain("The session is over.");
    expect(await getSession(owner, id)).toMatchObject({ status: "ended" });
  });

  it("with another day agreed: that is when the next one is, unless the ending is taken back", async () => {
    const { owner, patientId, id } = await inSession();
    await say(owner, id, "Hey.", ...says("Hiya."));
    const agreed = { tool: { reply: "See you in three weeks.", weeks: 3 } };
    await endSession(owner, id, { engine: createFakeEngine([agreed, returns(true)]) });
    const next = await startSession(owner, patientId);
    expect(next.turns[0]?.text).toContain("three weeks later");
    const other = await inSession();
    await say(other.owner, other.id, "Hey.", ...says("Hiya."));
    await endSession(other.owner, other.id, { engine: createFakeEngine([agreed, returns(true)]) });
    await takeBack(other.owner, other.id, 1);
    await endSession(other.owner, other.id, { engine: createFakeEngine([goes(), returns(true)]) });
    const [row] = await getDb()
      .select({ weeks: schema.patientSessions.weeksUntilNext })
      .from(schema.patientSessions)
      .where(eq(schema.patientSessions.id, other.id));
    expect(row?.weeks).toBe(1);
  });
});

describe("after time is up", () => {
  it("answers a question briefly, then the goodbye ends it", async () => {
    const { owner, id } = await inSession();
    await say(owner, id, "Hi Ruth.", ...says("Hello."));
    await setSession(id, { minutes: 50, phase: "closing" });

    const engine = createFakeEngine(says("The tablets, I suppose."));
    await sendToPatient(owner, id, "What would help with the nights?", { engine });
    expect(await getSession(owner, id)).toMatchObject({
      status: "open",
      phase: "closing",
      minutes: 50,
    });

    await say(owner, id, "Let's pick that up next week. Bye, Ruth.", goes(), notes());
    expect(await getSession(owner, id)).toMatchObject({ status: "ended" });
  });
});

describe("keeping on talking when time is up", () => {
  async function timeUp() {
    const room = await inSession();
    await say(room.owner, room.id, "Hi Ruth.", ...says("Hello."));
    await setSession(room.id, { minutes: 48 });
    await say(room.owner, room.id, "And the nights?", ...says("Long."));
    expect(await getSession(room.owner, room.id)).toMatchObject({ phase: "closing" });
    return room;
  }

  it("has no limit any more: only their goodbye ends it", async () => {
    const { owner, id } = await timeUp();
    expect(await keepTalking(owner, id)).toMatchObject({ status: "open", phase: "talk" });
    for (let n = 0; n < 9; n++) {
      const step = await say(owner, id, `Tell me more, ${n}.`, ...says("Well."));
      expect(step).toMatchObject({ phase: "talk", events: [{ kind: "patient" }] });
    }
    const engine = createFakeEngine([goes(), notes(), returns(true)]);
    await sendToPatient(owner, id, "Take care, Ruth. See you next week.", { engine });
    expect(JSON.stringify(engine.calls)).not.toContain("You keep talking");
    expect(await getSession(owner, id)).toMatchObject({ status: "ended" });
    const [row] = await getDb()
      .select({ endedBy: schema.patientSessions.endedBy })
      .from(schema.patientSessions)
      .where(eq(schema.patientSessions.id, id));
    expect(row?.endedBy).toBe("therapist");
    // Opened again, there is still no limit.
    expect((await reopenSession(owner, id)).session).toMatchObject({ phase: "talk" });
  });

  it("goes with what is taken back from before it", async () => {
    const { owner, id } = await timeUp();
    await keepTalking(owner, id);
    await say(owner, id, "Tell me more.", ...says("Well."));
    const lines = (await getSession(owner, id)).turns;
    const place = (text: string) => lines.find((turn) => turn.text === text)!.idx;
    expect((await takeBack(owner, id, place("Tell me more."))).session.turns.at(-1)?.text).toMatch(
      /^You keep talking/,
    );
    const { session } = await takeBack(owner, id, place("And the nights?"));
    expect(session.turns.map(({ text }) => text).join()).not.toContain("keep talking");
  });

  it("isn't there before time is up, or once it has ended", async () => {
    const { owner, id } = await inSession();
    await expect(keepTalking(owner, id)).rejects.toThrow("Time isn't up");
    await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
    await expect(keepTalking(owner, id)).rejects.toThrow("has ended");
  });
});
