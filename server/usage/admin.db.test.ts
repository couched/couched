import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { afterEach, expect, it, vi } from "vitest";

import { goes, patientOf, returns, says, someone } from "../../test/people.js";
import { SCENE } from "../../test/scene.js";
import { eraseAccount } from "../account/erase.js";
import { getDb, schema } from "../db/index.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { endSession, sendToPatient } from "../patients/in-session.js";
import { startSession } from "../patients/sessions.js";
import { adminNumbers, listPeople, personExists } from "./admin.js";
import { RUNNING_CALL, setPersonLimit, standingOf } from "./limits.js";

afterEach(() => vi.unstubAllEnvs());

const NOW = new Date();
const DAY = 86_400_000;
async function joins(daysAgo = 0, email = someone()) {
  const at = new Date(NOW.getTime() - daysAgo * DAY).toISOString();
  await getDb().execute(
    sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at) VALUES (${randomUUID()}, 'x', ${email}, true, ${at}, ${at})`,
  );
  return email;
}
const call = (
  ownerEmail: string,
  costMicros: number,
  more: Partial<typeof schema.modelCalls.$inferInsert> = {},
) =>
  getDb()
    .insert(schema.modelCalls)
    .values({
      id: randomUUID(),
      ownerEmail,
      job: "patient",
      engine: "test",
      model: "test",
      inputTokens: 100,
      outputTokens: 10,
      cacheReadTokens: 50,
      cacheWriteTokens: 0,
      costMicros,
      ownKey: false,
      ms: 1000,
      outcome: "ok",
      createdAt: NOW,
      ...more,
    });

it("counts what people did, and shows nothing they wrote", async () => {
  const [busy, quiet] = [await joins(3), await joins()];
  const SECRET = "The words of the session.";
  const { id } = await startSession(busy, await patientOf(busy));
  await sendToPatient(busy, id, SECRET, { engine: createFakeEngine(says(SECRET)) });
  await endSession(busy, id, { engine: createFakeEngine([goes(SECRET), returns(true)]) });
  await call(busy, 300_000);
  await call(busy, 5_000, { ownKey: true });
  // Still running: counted at the most it may cost, as the limits count it.
  await call(busy, 100_000, { outcome: RUNNING_CALL });
  await call(busy, 0, { outcome: "provider-error" });

  const numbers = await adminNumbers(7, NOW);
  expect(numbers.today).toMatchObject({ newPeople: 1, active: 1, sessions: 1, spent: 400_000 });
  expect(numbers.days).toHaveLength(7);
  expect(numbers.days.at(-1)).toMatchObject({
    back: 1,
    fresh: 0,
    sessions: 1,
    spent: 400_000,
    ownKeys: 5_000,
  });
  expect(numbers.steps.map(({ people }) => people)).toEqual([2, 1, 1, 1, 1]);
  expect(numbers.failures).toEqual([{ outcome: "provider-error", times: 1 }]);
  expect(numbers.jobs).toEqual([
    expect.objectContaining({ job: "patient", calls: 3, failed: 1, cost: 305_000 }),
  ]);
  expect(JSON.stringify(numbers)).not.toContain(SECRET);

  const { people, total } = await listPeople("", 0, NOW);
  expect(total).toBe(2);
  expect(people[0]).toMatchObject({
    email: busy,
    sessions: 1,
    spentToday: 400_000,
    spent: 400_000,
    ownKey: false,
  });
  expect(people[1]).toMatchObject({ email: quiet, seen: null });
  expect(
    (await listPeople(quiet.slice(0, 12).toUpperCase(), 0)).people.map(({ email }) => email),
  ).toEqual([quiet]);
  expect((await listPeople("%", 0)).total).toBe(0);
  expect(await personExists(` ${quiet.toUpperCase()} `)).toBe(true);
  expect(await personExists("nobody@example.com")).toBe(false);
});

it("counts evaluations in practice scenes with the ones in sessions", async () => {
  const result = { band: null, note: null, answer: "Yes.", examples: [], issue: null };
  await getDb()
    .insert(schema.practiceScenes)
    .values({
      id: randomUUID(),
      ownerEmail: someone(),
      skill: "feelings",
      scene: SCENE,
      attempts: [
        { text: "a", ownView: null, result },
        {
          text: "b",
          ownView: null,
          result,
          feedback: {
            evaluation: {
              views: [
                { approach: "cbt", name: "CBT", band: "helpful", note: "", alternatives: [] },
              ],
              issue: null,
            },
            aim: null,
            attempts: [],
            disagreed: ["cbt"],
          },
        },
      ],
    });
  expect((await adminNumbers(7)).approaches).toEqual([
    { name: "CBT", helpful: 1, mixed: 0, missed: 0, disagreed: 1 },
  ]);
});

it("counts what somebody spent before deleting their account, as the limit does", async () => {
  vi.stubEnv("COUCHED_ADMIN_EMAIL", "admin@example.com");
  const email = await joins();
  await call(email, 400_000);
  const before = (await adminNumbers(7, NOW)).today.atLimit;
  await eraseAccount(email);
  await joins(0, email);
  await setPersonLimit(email, 450_000, false);
  await call(email, 60_000);
  const [person] = (await listPeople(email, 0, NOW)).people;
  expect(person).toMatchObject({ spentToday: 460_000, spent: 460_000, paused: false });
  expect((await standingOf(email, { ownKey: false })).personSpent).toBe(person!.spentToday);
  expect((await adminNumbers(7, NOW)).today.atLimit).toBe(before + 1);
});
