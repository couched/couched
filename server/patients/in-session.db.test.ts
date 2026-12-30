import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { goes, patientOf, returns, says, slowEngine, someone } from "../../test/people.js";
import { getDb, schema } from "../db/index.js";
import type { Ideation } from "../domain/profile.js";
import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { deleteSession, endSession, sayInstead, sendToPatient, takeBack } from "./in-session.js";
import { changePatient, editPatient, getPatientChanges } from "./patients.js";
import { howItLanded } from "./replies.js";
import { getSession, startSession } from "./sessions.js";
import { loadPatient } from "./store.js";

let owner: string;
let patientId: string;
let sessionId: string;

beforeEach(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  owner = someone();
  patientId = await patientOf(owner);
  sessionId = (await startSession(owner, patientId)).id;
});

const send = (text: string, ...script: Parameters<typeof createFakeEngine>[0]) =>
  sendToPatient(owner, sessionId, text, { engine: createFakeEngine(script) });
const words = async () => (await getSession(owner, sessionId)).turns.map((turn) => turn.text);
const stateNow = async () => (await loadPatient(owner, patientId)).state;

describe("starting", () => {
  it("opens one session, however many times it's clicked at once", async () => {
    const other = await patientOf(owner);
    const started = await Promise.all(Array.from({ length: 5 }, () => startSession(owner, other)));
    expect(new Set(started.map((session) => session.id)).size).toBe(1);
    expect(started.filter((session) => !session.resumed)).toHaveLength(1);
    expect(started[0]?.turns).toHaveLength(1);
  });
});

describe("saying something", () => {
  it("keeps what was said, and how it left them", async () => {
    const step = await send(
      "Hi Ruth, what brings you?",
      ...says("I'm not sleeping.", { trust: 0.35 }),
    );
    expect(step).toMatchObject({
      therapistIdx: 1,
      phase: "talk",
      minutes: 4,
      events: [{ kind: "patient", text: "I'm not sleeping." }],
    });
    expect(await words()).toEqual([
      "First session. You start.",
      "Hi Ruth, what brings you?",
      "I'm not sleeping.",
    ]);
    expect((await stateNow()).trust).toBeCloseTo(0.35);
  });

  it("is answered once when it's sent twice at once", async () => {
    const both = await Promise.allSettled([
      send("Hello?", ...says("Hello.")),
      send("Hello?", ...says("Hello.")),
    ]);
    expect(both.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(both.find((result) => result.status === "rejected")).toMatchObject({
      reason: { code: "session-ended", status: 409 },
    });
    expect(await words()).toHaveLength(3);
  });

  it("changes nothing when the model fails", async () => {
    await expect(
      send("Hello?", { error: "overloaded" }, { error: "overloaded" }),
    ).rejects.toThrow();
    expect(await words()).toHaveLength(1);
    expect((await getSession(owner, sessionId)).minutes).toBe(0);
  });

  it("shows what they said even when no note could be made of how it went", async () => {
    const [answered] = says("Hello.");
    await send("Hello?", answered, { error: "overloaded" }, { error: "overloaded" });
    expect((await words()).at(-1)).toBe("Hello.");
    expect((await stateNow()).trust).toBe(0.3);
  });
});

describe("taking a reply back", () => {
  it("returns the patient to who they were", async () => {
    await send("Hi.", ...says("Hello.", { trust: 0.35 }));
    const before = await stateNow();
    const { therapistIdx } = await send(
      "Pull yourself together.",
      ...says("Right.", { trust: 0.1, distress: 0.6 }),
    );
    const back = await takeBack(owner, sessionId, therapistIdx!);
    expect(back.text).toBe("Pull yourself together.");
    expect(back.session.minutes).toBe(4);
    expect(await words()).toHaveLength(3);
    expect(await stateNow()).toEqual(before);
  });

  it("opens an ended session again", async () => {
    const { therapistIdx } = await send("Hi.", ...says("Hello."));
    await endSession(owner, sessionId, { engine: createFakeEngine([goes(), returns(true)]) });
    const back = await takeBack(owner, sessionId, therapistIdx!);
    expect(back.session).toMatchObject({ status: "open", phase: "talk", minutes: 0 });
  });

  it("isn't undone by an answer that was still on its way", async () => {
    const { therapistIdx } = await send("Hi.", ...says("Hello."));
    const { engine, asked, answer } = slowEngine(says("Too late."));
    const sending = sendToPatient(owner, sessionId, "And?", { engine });
    await asked;
    await takeBack(owner, sessionId, therapistIdx!);
    answer();
    await expect(sending).rejects.toMatchObject({ status: 409 });
    expect(await words()).toEqual(["First session. You start."]);
  });

  it("keeps a change made to them after that reply, with its line, and only what was said goes", async () => {
    const { therapistIdx } = await send("Hi.", ...says("Hello."));
    const angrier = { ...RUTH, hidden: { ...RUTH.hidden, personality: "Closed and cross." } };
    await changePatient(owner, patientId, "angrier", {
      engine: createFakeEngine([{ tool: angrier }]),
    });
    expect((await words()).at(-1)).toContain("You changed Ruth");
    expect((await loadPatient(owner, patientId)).profile.hidden.personality).toBe(
      "Closed and cross.",
    );
    const line = (await getSession(owner, sessionId)).turns.at(-1)!;
    const { session } = await takeBack(owner, sessionId, therapistIdx!);
    expect((await loadPatient(owner, patientId)).profile.hidden.personality).toBe(
      "Closed and cross.",
    );
    expect(session.turns.map(({ idx }) => idx)).toEqual([0, 1]);
    expect(session.turns.at(-1)).toEqual({ ...line, idx: 1 });
    expect((await getPatientChanges(owner, patientId, line.changeId)).changes).toHaveLength(1);
    // The next words come after it, and are answered by who they are now.
    const engine = createFakeEngine(says("What."));
    await sendToPatient(owner, sessionId, "Hi again.", { engine });
    expect(JSON.stringify(engine.calls[0])).toContain("Closed and cross.");
    expect((await words()).slice(-2)).toEqual(["Hi again.", "What."]);
  });

  it("keeps it too when other words are said instead, and drops it with the session", async () => {
    const { therapistIdx } = await send("Hi.", ...says("Hello.", { trust: 0.5 }));
    await editPatient(owner, patientId, { personality: "Closed and cross.", suicide: "none" });
    await sayInstead(owner, sessionId, therapistIdx!, "Come in.", {
      engine: createFakeEngine(says("Thanks.", { trust: 0.32 })),
    });
    expect(await words()).toEqual([
      "First session. You start.",
      "You changed Ruth’s profile: personality, suicide.",
      "Come in.",
      "Thanks.",
    ]);
    expect((await loadPatient(owner, patientId)).state).toMatchObject({
      ideation: "none",
      trust: 0.32,
    });
    await deleteSession(owner, sessionId);
    expect((await loadPatient(owner, patientId)).profile).toEqual(RUTH);
  });
});

describe("rewriting the profile", () => {
  it("leaves a line saying which parts, never what they say, and taking back keeps it", async () => {
    const { therapistIdx } = await send("Hi.", ...says("Hello."));
    const profile = await editPatient(owner, patientId, {
      personality: "Closed and cross.",
      suicide: "none",
    });
    expect(profile.parts).toMatchObject({ personality: "Closed and cross.", suicide: "none" });
    expect((await words()).at(-1)).toBe("You changed Ruth’s profile: personality, suicide.");
    expect((await loadPatient(owner, patientId)).state.ideation).toBe("none");
    await takeBack(owner, sessionId, therapistIdx!);
    const { profile: now, state } = await loadPatient(owner, patientId);
    expect(now.hidden.personality).toBe("Closed and cross.");
    expect(state.ideation).toBe("none");
  });

  it("calls them by a new name until the session is deleted", async () => {
    const { therapistIdx } = await send("Hi.", ...says("Hello."));
    await editPatient(owner, patientId, { name: "Rose Calloway" });
    await takeBack(owner, sessionId, therapistIdx!);
    expect((await loadPatient(owner, patientId)).name).toBe("Rose Calloway");
    await deleteSession(owner, sessionId);
    expect((await loadPatient(owner, patientId)).name).toBe(RUTH.intake.name);
  });

  it("can be shown afterwards, and is forgotten with its session", async () => {
    await endSession(owner, sessionId, { engine: createFakeEngine([goes(), returns(true)]) });
    const angrier = { ...RUTH, hidden: { ...RUTH.hidden, personality: "Closed and cross." } };
    const engine = createFakeEngine([{ tool: angrier }]);
    const { changeId: angrierId } = await changePatient(owner, patientId, "angrier", { engine });
    sessionId = (await startSession(owner, patientId)).id;
    const { therapistIdx } = await send("Hi.", ...says("Hello."));
    await editPatient(owner, patientId, { attitude: "Hopeful." });

    const seen = async () => (await getPatientChanges(owner, patientId)).changes;
    const [edit, change, ...older] = await seen();
    expect(older).toEqual([]);
    expect(edit).toMatchObject({ asked: null, differences: [{ part: "attitude" }] });
    expect(change).toMatchObject({
      asked: "angrier",
      differences: [{ part: "personality" }],
    });

    // Each line in the room opens its own change, and no other.
    const line = (await getSession(owner, sessionId)).turns.findLast((turn) => turn.changeId)!;
    const only = async (changeId: string) =>
      (await getPatientChanges(owner, patientId, changeId)).changes;
    expect(line.text).toContain("profile: therapy experience");
    expect(await only(line.changeId!)).toEqual([edit]);
    expect(await only(angrierId!)).toEqual([change]);
    expect(await only("nope")).toEqual([]);
    await expect(getPatientChanges(someone(), patientId)).rejects.toThrow("No patient");
    await takeBack(owner, sessionId, therapistIdx!);
    expect(await seen()).toEqual([edit, change]);
    await deleteSession(owner, sessionId);
    expect(await seen()).toEqual([change]);
  });

  it("has the age, the pronouns and the job follow, even in words", async () => {
    const facts = { age: 21, pronouns: "he/him", occupation: "Unemployed" };
    const written = { demographics: "Twenty-one-year-old man", work: "Lost his job in May" };
    await editPatient(owner, patientId, written, { engine: createFakeEngine([{ tool: facts }]) });
    const { profile } = await loadPatient(owner, patientId);
    expect(profile.intake).toMatchObject(facts);
    expect(profile.hidden).toMatchObject(written);
  });

  it("is saved all the same when no AI answers, with what can be read without one", async () => {
    const engine = createFakeEngine([{ error: "overloaded" }, { error: "overloaded" }]);
    await editPatient(owner, patientId, { demographics: "31-year-old man" }, { engine });
    const { profile } = await loadPatient(owner, patientId);
    expect(profile.intake).toMatchObject({ age: 31, pronouns: "he/him" });
  });

  it("does nothing when nothing is different", async () => {
    const before = await words();
    await editPatient(owner, patientId, { personality: RUTH.hidden.personality });
    expect(await words()).toEqual(before);
  });

  it("keeps an answer that came while they were writing", async () => {
    await getDb()
      .update(schema.patients)
      .set({ state: { ...(await loadPatient(owner, patientId)).state, disclosed: ["work"] } })
      .where(eq(schema.patients.id, patientId));
    const profile = await editPatient(owner, patientId, {
      deeper: RUTH.unsaid.map(({ content }) => `${content} Still.`),
    });
    expect(profile.toldYou).toEqual([RUTH.unsaid[0]!.content]);
    expect(profile.parts.deeper.every((line) => line.endsWith("Still."))).toBe(true);
  });
});

describe("saying something else instead", () => {
  it("carries on from the new words", async () => {
    const { therapistIdx } = await send("Cheer up.", ...says("Right.", { trust: 0.2 }));
    const step = await sayInstead(owner, sessionId, therapistIdx!, "That sounds hard.", {
      engine: createFakeEngine(says("It is.", { trust: 0.36 })),
    });
    expect(step.session.turns.map((turn) => turn.text)).toEqual([
      "First session. You start.",
      "That sounds hard.",
      "It is.",
    ]);
    expect(step.session.minutes).toBe(4);
    expect((await stateNow()).trust).toBeCloseTo(0.36);
  });

  it("leaves everything as it was when the model fails", async () => {
    const { therapistIdx } = await send("Cheer up.", ...says("Right.", { trust: 0.2 }));
    await send("Sorry.", ...says("It's fine."));
    const [before, state] = [await words(), await stateNow()];
    await expect(
      sayInstead(owner, sessionId, therapistIdx!, "That sounds hard.", {
        engine: createFakeEngine([{ error: "overloaded" }, { error: "overloaded" }]),
      }),
    ).rejects.toThrow();
    expect(await words()).toEqual(before);
    expect(await stateNow()).toEqual(state);
  });
});

describe("changing a session once there's a newer one", () => {
  it("is refused, even when the newer one starts while the patient is answering", async () => {
    const { therapistIdx } = await send("Cheer up.", ...says("Right."));
    await endSession(owner, sessionId, { engine: createFakeEngine([goes(), returns(true)]) });
    const { engine, asked, answer } = slowEngine(says("It is."));
    const instead = sayInstead(owner, sessionId, therapistIdx!, "That sounds hard.", { engine });
    await asked;
    const next = await startSession(owner, patientId);
    answer();
    await expect(instead).rejects.toMatchObject({ code: "session-ended", status: 409 });
    expect((await getSession(owner, sessionId)).status).toBe("ended");
    expect((await getSession(owner, next.id)).status).toBe("open");
    await expect(takeBack(owner, sessionId, therapistIdx!)).rejects.toMatchObject({ status: 409 });
  });
});

describe("changing a patient", () => {
  it("isn't done without a line in the room, when a session opens while they're being rewritten", async () => {
    await endSession(owner, sessionId, { engine: createFakeEngine([goes(), returns(true)]) });
    const angrier = { ...RUTH, hidden: { ...RUTH.hidden, personality: "Closed and cross." } };
    const { engine, asked, answer } = slowEngine([{ tool: angrier }]);
    const changing = changePatient(owner, patientId, "angrier", { engine });
    await asked;
    await startSession(owner, patientId);
    answer();
    await expect(changing).rejects.toMatchObject({ code: "session-ended", status: 409 });
    expect((await loadPatient(owner, patientId)).profile).toEqual(RUTH);
  });
});

describe("changing a patient between sessions", () => {
  const as = (ideationMax: Ideation, personality: string) => ({
    tool: {
      ...RUTH,
      hidden: { ...RUTH.hidden, personality, risk: { ...RUTH.hidden.risk, ideationMax } },
    },
  });
  const change = (how: string, to: ReturnType<typeof as>) =>
    changePatient(owner, patientId, how, { engine: createFakeEngine([to]) });
  beforeEach(async () => {
    await send("Hi.", ...says("Hello.", { trust: 0.35 }));
    await endSession(owner, sessionId, { engine: createFakeEngine([goes(), returns(true)]) });
  });

  it("is where the next session starts from, and what taking its first reply back returns to", async () => {
    await change("more guarded", as("none", "Closed."));
    const changed = await stateNow();
    expect(changed.ideation).toBe("none");
    sessionId = (await startSession(owner, patientId)).id;
    await send("How are you?", ...says("Fine.", { trust: changed.trust + 0.06 }));
    await endSession(owner, sessionId, { engine: createFakeEngine([goes(), returns(true)]) });
    expect((await howItLanded(owner, sessionId, 1)).moved).toBe("opened");
    await takeBack(owner, sessionId, 1);
    expect(await stateNow()).toEqual(changed);
    await deleteSession(owner, sessionId);
    expect(await stateNow()).toEqual(changed);
  });

  it("isn't undone by other words being said in the last session at the same time", async () => {
    const { engine, asked, answer } = slowEngine(says("It is."));
    const instead = sayInstead(owner, sessionId, 1, "That sounds hard.", { engine });
    await asked;
    await change("angrier", as("wish-dead", "Closed and cross."));
    answer();
    await expect(instead).rejects.toMatchObject({ status: 409 });
    const { profile } = await loadPatient(owner, patientId);
    expect(profile.hidden.personality).toBe("Closed and cross.");
  });
});

describe("throwing a session away", () => {
  it("is as if it never happened", async () => {
    const before = await stateNow();
    await send("Hi.", ...says("Hello.", { trust: 0.36 }));
    await deleteSession(owner, sessionId);
    expect(await stateNow()).toEqual(before);
    const left = await getDb()
      .select()
      .from(schema.turns)
      .where(and(eq(schema.turns.patientId, patientId)));
    expect(left).toEqual([]);
  });
});
