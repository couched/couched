import { sql } from "drizzle-orm";
import { beforeAll, expect, it, vi } from "vitest";

import { someone } from "../../test/people.js";
import { getDb } from "../db/index.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { myUse } from "./mine.js";
import { canKeepKeys, readOwnKey, removeOwnKey, saveOwnKey, tryKey } from "./own-key.js";

const KEY = "sk-ant-api03-not-a-real-key-1234";
beforeAll(() => {
  process.env.SECRETS_ENCRYPTION_KEY = "only-for-this-test-0123456789abcdef";
});

it("keeps a key encrypted, for its owner only", async () => {
  const owner = someone();
  expect(canKeepKeys()).toBe(true);
  await saveOwnKey(owner, KEY);
  expect((await readOwnKey(owner))?.value).toBe(KEY);
  expect(await readOwnKey(someone())).toBeNull();
  const stored = JSON.stringify(await getDb().execute(sql`SELECT * FROM app_secrets`));
  expect(stored).toContain(owner);
  expect(stored).not.toContain(KEY);
});

it("shows its owner nothing but the end of it", async () => {
  const owner = someone();
  await saveOwnKey(owner, KEY);
  const use = await myUse(owner);
  expect(use.ownKey).toEqual({ ending: "1234", month: 0 });
  expect(JSON.stringify(use)).not.toContain("not-a-real-key");
});

it("is gone once it's removed", async () => {
  const owner = someone();
  await saveOwnKey(owner, KEY);
  await removeOwnKey(owner);
  expect(await readOwnKey(owner)).toBeNull();
  expect((await myUse(owner)).ownKey).toBeNull();
});

it("says what is wrong with a key that doesn't work", async () => {
  expect(await tryKey(KEY, createFakeEngine([{ text: "Yes." }]))).toBeNull();
  expect(await tryKey(KEY, createFakeEngine([]))).toContain("couldn’t be reached");
});

it("doesn't take a key that never got an answer", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
  const quiet = { ...createFakeEngine([]), async *stream() {} };
  expect(await tryKey(KEY, quiet)).toContain("couldn’t be reached");
  timeout.mockRestore();
});
