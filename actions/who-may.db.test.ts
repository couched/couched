/**
 * Who may do what, for every action there is. The list comes from the folder:
 * an action nobody has said anything about here fails the test.
 */
import { randomUUID } from "node:crypto";

import { runWithRequestContext } from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { getDb, schema } from "../server/db/index.js";
import { createFakeEngine } from "../server/llm/fake-engine.js";
import { saveCoachNote } from "../server/patients/coach-notes.js";
import { endSession, sendToPatient } from "../server/patients/in-session.js";
import { startSession } from "../server/patients/sessions.js";
import { goes, patientOf, returns, says, someone } from "../test/people.js";

const ADMIN = "admin@example.com";
const files = import.meta.glob<{ default: Action }>(["./*.ts", "!./run.ts", "!./*.test.ts"]);
const names = Object.keys(files).map((file) => file.slice(2, -3));

interface Action {
  run: (args: unknown, ctx?: unknown) => Promise<unknown>;
  requiresAuth?: boolean;
}
const load = async (name: string) => (await files[`./${name}.ts`]!()).default;
const runAs = async (name: string, args: unknown, userEmail?: string) => {
  const { run } = await load(name);
  return userEmail
    ? runWithRequestContext({ userEmail }, () => run(args, { userEmail, caller: "http" }))
    : run(args, { caller: "http" });
};

/** Somebody's things, for a stranger to try to get at. */
const theirs = {
  owner: someone(),
  patient: "",
  open: "",
  ended: "",
  scene: "",
  chat: randomUUID(),
};

/** Actions about one thing: what a stranger would send. */
const ABOUT: Record<string, () => Record<string, unknown>> = {
  "answer-practice": () => ({ sceneId: theirs.scene, text: "Hello", ownView: null }),
  "change-patient": () => ({ id: theirs.patient, change: "angrier" }),
  "delete-patient": () => ({ id: theirs.patient }),
  "delete-scene": () => ({ id: theirs.scene }),
  "delete-session": () => ({ id: theirs.open }),
  disagree: () => ({ sessionId: theirs.open, turnIdx: 1, approach: "cbt", disagree: true }),
  "edit-patient-profile": () => ({ id: theirs.patient, edits: { personality: "Open" } }),
  "end-session": () => ({ sessionId: theirs.open }),
  "evaluate-reply": () => ({
    sessionId: theirs.open,
    turnIdx: 1,
    approaches: ["cbt"],
    ownView: null,
  }),
  "get-coach-chat": () => ({ id: theirs.chat }),
  "get-patient-file": () => ({ id: theirs.patient }),
  "get-patient-changes": () => ({ id: theirs.patient }),
  "get-patient-profile": () => ({ id: theirs.patient }),
  "get-scene": () => ({ id: theirs.scene }),
  "get-session": () => ({ id: theirs.open }),
  "how-it-landed": () => ({ sessionId: theirs.ended, turnIdx: 1 }),
  "keep-talking": () => ({ sessionId: theirs.open }),
  "rate-own-reply": () => ({ sessionId: theirs.open, turnIdx: 1, ownView: "mixed" }),
  "rate-practice": () => ({ sceneId: theirs.scene, ownView: "mixed" }),
  "review-session": () => ({ sessionId: theirs.ended }),
  "say-again": () => ({ sessionId: theirs.open, turnIdx: 1, text: "Hello" }),
  "say-instead": () => ({ sessionId: theirs.open, turnIdx: 1, text: "Hello" }),
  "send-to-patient": () => ({ sessionId: theirs.open, text: "Hello" }),
  "start-session": () => ({ patientId: theirs.patient }),
  "suggest-replies": () => ({ sessionId: theirs.open }),
  "reopen-session": () => ({ sessionId: theirs.ended }),
  "take-back": () => ({ sessionId: theirs.open, turnIdx: 1 }),
  "take-back-practice": () => ({ sceneId: theirs.scene, idx: 0 }),
};
/** Lists: a stranger gets their own, which is empty. */
const LISTS: Record<string, string> = {
  "list-patients": "patients",
  "list-scenes": "scenes",
  "list-coach-chats": "chats",
};
/** For the people who run the site. For anyone else they aren't there. */
const ADMINS: Record<string, unknown> = {
  "delete-message": { id: "x" },
  "get-admin-numbers": { days: 30 },
  "list-messages": { shown: 0 },
  "list-people": { search: "", from: 0 },
  "list-tables": {},
  "mark-message": { id: "x", read: true },
  "read-table": { table: "patients" },
  "set-limits": { person: null, site: null },
  "set-person-limit": { email: "x@example.com", limit: null, paused: false },
};
/** Only ever about whoever asks, or about nobody. `ask-coach`, `delete-all` and `delete-coach-chat` have tests of their own below. */
const OWN: Record<string, unknown> = {
  "ask-coach": { message: "Hello" },
  "create-patient": { random: true },
  "delete-account": { email: "x" },
  "delete-all": { what: "patients" },
  "delete-coach-chat": { id: "x" },
  "draft-skill": { wish: "Sitting with silence" },
  "get-use": {},
  "list-skills": {},
  "note-where-from": { from: "example.com" },
  "remove-own-key": {},
  "save-own-key": { key: "x" },
  "search-knowledge": { query: "sleep" },
  "start-practice": { skill: null },
};
const ANYONE = ["contact-us"];

beforeAll(async () => {
  const { owner } = theirs;
  theirs.patient = await patientOf(owner);
  theirs.open = (await startSession(owner, theirs.patient)).id;
  await sendToPatient(owner, theirs.open, "Hi Ruth.", {
    engine: createFakeEngine(says("A very private thing.")),
  });
  const another = await patientOf(owner);
  theirs.ended = (await startSession(owner, another)).id;
  await sendToPatient(owner, theirs.ended, "Hi.", { engine: createFakeEngine(says("Hello.")) });
  await endSession(owner, theirs.ended, { engine: createFakeEngine([goes(), returns(true)]) });
  theirs.scene = randomUUID();
  const scene = {
    name: "Joan",
    who: "61, retired",
    before: "",
    lines: [{ speaker: "patient" as const, text: "Hello." }],
    truth: "A very private thing.",
    examples: [],
  };
  await getDb()
    .insert(schema.practiceScenes)
    .values({ id: theirs.scene, ownerEmail: owner, skill: "feelings", scene: scene });
  await saveCoachNote(
    owner,
    { chatId: theirs.chat },
    { question: "A very private thing?", answer: "Yes.", sources: [] },
  );
});
afterEach(() => vi.unstubAllEnvs());

it("every action has a rule here", () => {
  expect(
    [
      ...Object.keys(ABOUT),
      ...Object.keys(LISTS),
      ...Object.keys(ADMINS),
      ...Object.keys(OWN),
      ...ANYONE,
    ].sort(),
  ).toEqual(names.sort());
});

describe("signed out", () => {
  it.each(names.filter((name) => !ANYONE.includes(name)))("%s needs an account", async (name) => {
    expect((await load(name)).requiresAuth).not.toBe(false);
    await expect(
      runAs(name, ABOUT[name]?.() ?? ADMINS[name] ?? OWN[name] ?? {}),
    ).rejects.toMatchObject({ statusCode: 401 });
  });
});

describe("somebody else's things", () => {
  it.each(Object.keys(ABOUT))("%s says they aren't there", async (name) => {
    const failure = await runAs(name, ABOUT[name]!(), someone()).catch((error: unknown) => error);
    expect(failure).toMatchObject({ statusCode: 404 });
    expect(String(failure)).not.toMatch(/private|Ruth|Joan/);
  });

  it.each([
    ["evaluate-reply", { approaches: ["cbt"] }],
    ["say-again", { text: "Hello" }],
    ["disagree", { approach: "cbt", disagree: true }],
  ])("%s doesn't find a scene of theirs either", async (name, more) => {
    const about = { sceneId: theirs.scene, turnIdx: 0, ...more };
    await expect(runAs(name, about, someone())).rejects.toMatchObject({ statusCode: 404 });
  });

  it("start-practice doesn't find their patient", async () => {
    const about = { skill: "feelings", patientId: theirs.patient };
    await expect(runAs("start-practice", about, someone())).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it.each(Object.entries(LISTS))("%s doesn't list them", async (name, key) => {
    expect(await runAs(name, {}, someone())).toMatchObject({ [key]: [] });
    expect(((await runAs(name, {}, theirs.owner)) as Record<string, unknown[]>)[key]).not.toEqual(
      [],
    );
  });

  it("the Coach can't be asked about them", async () => {
    for (const about of [
      { sessionId: theirs.open },
      { sessionId: theirs.ended },
      { sceneId: theirs.scene },
    ]) {
      await expect(
        runAs(
          "ask-coach",
          {
            message: "What did they say?",
            history: [],
            sessionId: null,
            sceneId: null,
            chatId: null,
            about: null,
            awaitingDescription: false,
            ...about,
          },
          someone(),
        ),
      ).rejects.toMatchObject({ statusCode: 404 });
    }
  });

  it("deleting all of your own leaves theirs", async () => {
    for (const what of ["patients", "chats", "practice"])
      await runAs("delete-all", { what }, someone());
    for (const [name, key] of Object.entries(LISTS)) {
      const list = (await runAs(name, {}, theirs.owner)) as Record<string, unknown[]>;
      expect(list[key]).not.toEqual([]);
    }
  });

  it("deleting a chat with their id deletes nothing", async () => {
    await runAs("delete-coach-chat", { id: theirs.chat }, someone()).catch(() => undefined);
    expect(await runAs("get-coach-chat", { id: theirs.chat }, theirs.owner)).toMatchObject({
      notes: [{ answer: "Yes." }],
    });
  });
});

describe("deleting all", () => {
  it.each(["patients", "chats", "practice"])("%s go, and the other two stay", async (what) => {
    const owner = someone();
    await patientOf(owner);
    const patient = await patientOf(owner);
    const { id: sessionId } = await startSession(owner, patient);
    const note = { question: "Why?", answer: "Because.", sources: [] };
    await saveCoachNote(owner, { sessionId }, note);
    for (const chatId of [randomUUID(), randomUUID()]) await saveCoachNote(owner, { chatId }, note);
    const [scene] = await getDb()
      .select()
      .from(schema.practiceScenes)
      .where(eq(schema.practiceScenes.id, theirs.scene));
    for (const id of [randomUUID(), randomUUID()])
      await getDb()
        .insert(schema.practiceScenes)
        .values({ ...scene!, id, ownerEmail: owner });

    await runAs("delete-all", { what }, owner);
    const count = async (name: string) =>
      ((await runAs(name, {}, owner)) as Record<string, unknown[]>)[LISTS[name]!]!.length;
    expect({
      patients: await count("list-patients"),
      chats: await count("list-coach-chats"),
      practice: await count("list-scenes"),
    }).toEqual({ patients: 2, chats: 2, practice: 2, [what]: 0 });
    // What was asked beside a session belongs to it.
    const kept = await getDb()
      .select()
      .from(schema.coachNotes)
      .where(eq(schema.coachNotes.sessionId, sessionId));
    expect(kept).toHaveLength(what === "patients" ? 0 : 1);
  });
});

describe("the admin's actions", () => {
  it.each(Object.entries(ADMINS))("%s isn't there for anyone else", async (name, args) => {
    vi.stubEnv("COUCHED_ADMIN_EMAIL", ADMIN);
    await expect(runAs(name, args, someone())).rejects.toMatchObject({ statusCode: 404 });
  });
});
