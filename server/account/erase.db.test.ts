import { randomUUID } from "node:crypto";

import { runWithRequestContext } from "@agent-native/core/server/request-context";
import { sql, type SQL } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { patientOf, says, someone } from "../../test/people.js";
import { SCENE } from "../../test/scene.js";
import { getDb, schema } from "../db/index.js";
import { rowsOf } from "../db/rows.js";
import { RUTH } from "../domain/ready-made.js";
import { createFakeEngine, type ScriptedReply } from "../llm/fake-engine.js";
import { saveCoachNote } from "../patients/coach-notes.js";
import { sendToPatient } from "../patients/in-session.js";
import { createPatient } from "../patients/patients.js";
import { startPractice } from "../patients/practice.js";
import { startSession } from "../patients/sessions.js";
import { setCameFrom, setPersonLimit, standingOf } from "../usage/limits.js";
import { keepMessage } from "../usage/messages.js";
import { openCall } from "../usage/meter.js";
import { readOwnKey, saveOwnKey } from "../usage/own-key.js";
import { eraseAccount } from "./erase.js";
import {
  AccountGone,
  askedNow,
  goneAs,
  leaving as nearlyGone,
  left as goneForGood,
} from "./gone.js";

const list = async <T>(query: SQL): Promise<T[]> => rowsOf<T>(await getDb().execute(query));

/** Every table that still holds this text anywhere, in any column. */
async function whereIs(text: string): Promise<string[]> {
  const tables = await list<{ table_name: string }>(
    sql`SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`,
  );
  const holds = await Promise.all(
    tables.map(async ({ table_name: name }) =>
      (
        await list(
          sql`SELECT 1 FROM ${sql.identifier(name)} t WHERE strpos(lower(t::text), ${text.toLowerCase()}) > 0 LIMIT 1`,
        )
      ).length
        ? [name]
        : [],
    ),
  );
  return holds.flat().sort();
}

/** Somebody with a bit of everything, the way the framework and Couched keep it. */
async function settledIn(email: string) {
  const [user, org] = [randomUUID(), randomUUID()];
  const db = getDb();
  await db.execute(
    sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at) VALUES (${user}, 'Sam', ${email}, false, now(), now())`,
  );
  await db.execute(
    sql`INSERT INTO organizations (id, name, created_by, created_at) VALUES (${org}, 'Mine', ${email}, 0)`,
  );
  await db.execute(
    sql`INSERT INTO org_members (id, org_id, email, role, joined_at) VALUES (${randomUUID()}, ${org}, ${email}, 'owner', 0)`,
  );
  await db.execute(
    sql`INSERT INTO settings (key, value, updated_at) VALUES (${`u:${email}:active-org-id`}, '{}', 0)`,
  );
  await db.execute(
    sql`INSERT INTO application_state (session_id, key, value, updated_at) VALUES (${email}, 'navigation', '{}', 0)`,
  );

  const session = await startSession(email, await patientOf(email));
  await sendToPatient(email, session.id, "Hi Ruth.", {
    engine: createFakeEngine(says("Hello.")),
  });
  await saveCoachNote(
    email,
    { chatId: randomUUID() },
    { question: "What now?", answer: "Wait.", sources: [] },
  );
  await setPersonLimit(email, 1000, false);
  await keepMessage({ name: "Sam", email, text: "Hello", account: email });
  await db.insert(schema.modelCalls).values({
    id: randomUUID(),
    ownerEmail: email,
    job: "patient",
    engine: "demo",
    model: "demo",
    inputTokens: 1,
    outputTokens: 1,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    costMicros: 7,
    ownKey: false,
    outcome: "ok",
    ms: 1,
  });
  return { user, org, session: session.id };
}

it("leaves nothing of theirs in any table, and everyone else's things alone", async () => {
  const [leaving, staying] = [someone(), someone()];
  const theirs = await settledIn(leaving);
  const other = await settledIn(staying);
  const before = await whereIs(staying);
  expect(before).toEqual(
    expect.arrayContaining([
      "contact_messages",
      "model_calls",
      "org_members",
      "settings",
      "turns",
      "user",
    ]),
  );
  expect(await whereIs(leaving)).toEqual(before);

  await eraseAccount(leaving.toUpperCase());

  for (const trace of [leaving, theirs.user, theirs.org, theirs.session])
    expect(await whereIs(trace)).toEqual([]);
  expect(await whereIs(staying)).toEqual(before);
  expect(await whereIs(other.session)).toContain("turns");
});

it("finds what is theirs however the framework keeps an email or an id", async () => {
  const db = getDb();
  await db.execute(sql`CREATE TABLE later (user_email varchar(255), user_id uuid)`);
  const [leaving, staying] = [someone(), someone()];
  const { user } = await settledIn(leaving);
  await db.execute(
    sql`INSERT INTO later VALUES (${leaving}, NULL), (NULL, ${user}::uuid), (${staying}, NULL)`,
  );
  await eraseAccount(leaving);
  expect(await list(sql`SELECT user_email FROM later`)).toEqual([{ user_email: staying }]);
  await db.execute(sql`DROP TABLE later`);
});

it("leaves a message that only gave their address: anyone could have typed it", async () => {
  const email = someone();
  await settledIn(email);
  await keepMessage({ name: "Alex", email, text: "Somebody is using my address", account: null });
  await eraseAccount(email);
  const left = await list<{ text: string }>(
    sql`SELECT text FROM contact_messages WHERE email = ${email}`,
  );
  expect(left).toEqual([{ text: "Somebody is using my address" }]);
});

it("keeps what their calls cost, under nobody's name", async () => {
  const spent = () => list<{ sum: string }>(sql`SELECT sum(cost_micros) AS sum FROM model_calls`);
  const email = someone();
  await settledIn(email);
  const before = await spent();
  await eraseAccount(email);
  expect(await spent()).toEqual(before);
  expect(await whereIs(goneAs(email))).toEqual(["gone", "model_calls"]);
});

describe("something asked for just before they left", () => {
  const note = { question: "What now?", answer: "Wait.", sources: [] };
  /** Whatever still wants to be kept once the account has gone. */
  const late: [string, (email: string) => Promise<unknown>][] = [
    ["a chat with the Coach", (email) => saveCoachNote(email, { chatId: randomUUID() }, note)],
    ["their own Claude key", (email) => saveOwnKey(email, "sk-ant-not-a-real-key-1234")],
    ["where they came from", (email) => setCameFrom(email, "a friend")],
    [
      "a message",
      (email) => keepMessage({ name: "Sam", email: someone(), text: "Hello", account: email }),
    ],
    [
      "another call to the AI",
      async (email) => await runWithRequestContext({ userEmail: email }, openCall),
    ],
  ];
  it.each(late)("isn't kept: %s", async (_, keep) => {
    process.env.SECRETS_ENCRYPTION_KEY = "only-for-this-test-0123456789abcdef";
    const email = someone();
    await settledIn(email);
    const asked = askedNow(async () => {
      await eraseAccount(email);
      return keep(email);
    });
    await expect(asked).rejects.toThrow(AccountGone);
    expect(await whereIs(email)).toEqual([]);
  });

  it("isn't kept: a patient or a scene the AI was still writing", async () => {
    const email = someone();
    /** They leave while the model is at work. */
    const leaves = (reply: ScriptedReply) => {
      const engine = createFakeEngine([reply]);
      return {
        ...engine,
        async *stream(options: Parameters<typeof engine.stream>[0]) {
          await eraseAccount(email);
          yield* engine.stream(options);
        },
      };
    };
    await expect(
      askedNow(() => createPatient(email, { random: true }, { engine: leaves({ tool: RUTH }) })),
    ).rejects.toThrow(AccountGone);
    await expect(
      askedNow(() => startPractice(email, "feelings", { engine: leaves({ tool: SCENE }) })),
    ).rejects.toThrow(AccountGone);
    expect(await whereIs(email)).toEqual([]);
  });

  it("isn't kept in the moment before the account is gone for good, either", async () => {
    const email = someone();
    const keep = () => askedNow(() => saveCoachNote(email, { chatId: randomUUID() }, note));
    await getDb().transaction((tx) => nearlyGone(tx, email, false));
    await expect(keep()).rejects.toThrow(AccountGone);
    await goneForGood(email);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await keep()).toBe(true);
  });

  it("doesn't stop them coming back with the same email", async () => {
    const email = someone();
    await settledIn(email);
    await setPersonLimit(email, null, true);
    await eraseAccount(email);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await askedNow(() => saveCoachNote(email, { chatId: randomUUID() }, note));
    expect(await whereIs(email)).toEqual(["coach_notes"]);
    expect((await standingOf(email, { ownKey: false })).paused).toBe(true);
    await setPersonLimit(email, null, false);
    expect((await standingOf(email, { ownKey: false })).paused).toBe(false);
    expect(await readOwnKey(email)).toBeNull();
  });
});
