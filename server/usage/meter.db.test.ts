import { runWithRequestContext } from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { someone } from "../../test/people.js";
import { eraseAccount } from "../account/erase.js";
import { getDb, schema } from "../db/index.js";
import { MICROS, RUNNING } from "../domain/spending.js";
import { setLimits, setPersonLimit, spentBy } from "./limits.js";
import { asOneThing, LimitError, openCall, UnownedCall } from "./meter.js";
import { myUse } from "./mine.js";

const ADMIN = "admin@example.com";
const START = new Date(0);
const NOTHING = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

beforeEach(async () => {
  vi.stubEnv("COUCHED_ADMIN_EMAIL", ADMIN);
  await getDb().delete(schema.modelCalls);
  await setLimits({ person: MICROS / 2, site: 10 * MICROS });
});
afterEach(() => vi.unstubAllEnvs());

const as = async <T>(userEmail: string, work: () => Promise<T>): Promise<T> =>
  runWithRequestContext({ userEmail }, work);
const call = (owner: string) => as(owner, openCall);
/** One call from start to finish, costing this much with Sonnet: $10 per million tokens written. */
const spend = async (owner: string, micros: number) =>
  as(owner, async () => {
    const opened = await openCall();
    await opened?.finish({
      job: "patient",
      engine: "anthropic",
      model: "claude-sonnet-5-5",
      tokens: { ...NOTHING, outputTokens: micros / 10 },
      outcome: "ok",
      ms: 5,
    });
  });

describe("the daily limit", () => {
  it("holds when thirty calls start at once", async () => {
    const owner = someone();
    const results = await Promise.allSettled(Array.from({ length: 30 }, () => call(owner)));
    const refused = results.filter((result) => result.status === "rejected");
    expect(results.length - refused.length).toBe(MICROS / 2 / RUNNING);
    for (const { reason } of refused) expect(reason).toBeInstanceOf(LimitError);
  });

  it("counts what a call really cost once it's done", async () => {
    const owner = someone();
    await spend(owner, 30_000);
    expect(await spentBy(owner, START, false)).toBe(30_000);
  });

  it("refuses the next thing, but lets what has begun finish", async () => {
    const owner = someone();
    await spend(owner, MICROS / 2);
    await expect(call(owner)).rejects.toMatchObject({ code: "limit" });
    const other = someone();
    await as(other, () =>
      asOneThing(async () => {
        await openCall();
        await setPersonLimit(other, 0, false);
        await expect(openCall()).resolves.not.toBeNull();
      }),
    );
  });

  it("is everyone's together for the site", async () => {
    await setLimits({ person: null, site: RUNNING * 3 });
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => call(someone())));
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(3);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({
      reason: { code: "site-limit" },
    });
  });

  it("can be one person's own, also when everyone else has none", async () => {
    await setLimits({ person: null, site: null });
    const owner = someone();
    await setPersonLimit(owner, 10_000, false);
    await spend(owner, 10_000);
    await expect(call(owner)).rejects.toMatchObject({ code: "limit" });
    await expect(call(someone())).resolves.not.toBeNull();
  });

  it("stops a paused account, and never an admin", async () => {
    const owner = someone();
    await setPersonLimit(owner, null, true);
    await expect(call(owner)).rejects.toMatchObject({ code: "paused" });
    await setLimits({ person: 0, site: 0 });
    await expect(call(ADMIN)).resolves.not.toBeNull();
  });

  it("doesn't show someone what is only set aside for calls still going", async () => {
    const owner = someone();
    await spend(owner, 30_000);
    await Promise.all([call(owner), call(owner)]);
    expect(await spentBy(owner, START, false)).toBe(30_000 + 2 * RUNNING);
    expect((await myUse(owner)).spent).toBe(30_000);
  });

  it("goes on counting a call that was cut off, as the most it could have cost", async () => {
    const owner = someone();
    await call(owner);
    await getDb()
      .update(schema.modelCalls)
      .set({ createdAt: new Date(Date.now() - 60 * 60_000) })
      .where(eq(schema.modelCalls.ownerEmail, owner));
    expect(await spentBy(owner, START, false)).toBe(RUNNING);
  });

  it("isn't undone by deleting the account and signing up again", async () => {
    const owner = someone();
    await spend(owner, MICROS / 2);
    await setPersonLimit(owner, null, true);
    await eraseAccount(owner);
    expect(await spentBy(owner, START, false)).toBe(MICROS / 2);
    await expect(call(owner)).rejects.toMatchObject({ code: "paused" });
    await setPersonLimit(owner, null, false);
    await expect(call(owner)).rejects.toMatchObject({ code: "limit" });
  });

  it("isn't made for a request with nobody signed in, and isn't counted outside one", async () => {
    await expect(runWithRequestContext({}, openCall)).rejects.toBeInstanceOf(UnownedCall);
    await expect(openCall()).resolves.toBeNull();
  });

  it("isn't there when you run Couched for yourself", async () => {
    vi.stubEnv("COUCHED_ADMIN_EMAIL", "");
    const owner = someone();
    await setPersonLimit(owner, 0, false);
    await expect(call(owner)).resolves.not.toBeNull();
  });
});
