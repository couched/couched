import { expect, it } from "vitest";

import { someone } from "../../test/people.js";
import { getDb, schema } from "../db/index.js";
import { MESSAGES_A_DAY } from "../domain/messages.js";
import {
  deleteMessage,
  keepMessage,
  listMessages,
  markMessage,
  unreadMessages,
} from "./messages.js";

it("takes a few messages a day from one address, however fast they come", async () => {
  const email = someone();
  const answers = await Promise.all(
    Array.from({ length: 20 }, () =>
      keepMessage({ name: "Sam", email, text: "Hello", account: null }),
    ),
  );
  expect(answers.filter((no) => no === null)).toHaveLength(MESSAGES_A_DAY.person);
  expect((await listMessages(0)).total).toBe(MESSAGES_A_DAY.person);
});

it("lists unread ones first, and can be marked and deleted", async () => {
  const send = (text: string) =>
    keepMessage({ name: "Sam", email: someone(), text, account: null });
  await send("First.");
  await send("Second.");
  const unread = await unreadMessages();
  const [latest, earlier] = (await listMessages(0)).messages;
  expect([latest?.text, earlier?.text]).toEqual(["Second.", "First."]);

  await markMessage(latest!.id, true);
  expect(await unreadMessages()).toBe(unread - 1);
  expect((await listMessages(0)).messages.at(-1)?.id).toBe(latest!.id);
  await markMessage(latest!.id, false);
  expect(await unreadMessages()).toBe(unread);

  await deleteMessage(earlier!.id);
  expect((await listMessages(0)).messages.map(({ id }) => id)).not.toContain(earlier!.id);
});

it("skips none that are unread when some were read in between", async () => {
  await getDb().delete(schema.contactMessages);
  for (let n = 0; n < 25; n++)
    await keepMessage({ name: "Sam", email: someone(), text: `Number ${n}`, account: null });
  const first = (await listMessages(0)).messages;
  expect(first).toHaveLength(10);
  const seen = new Set(first.map(({ id }) => id));
  for (const { id } of first.slice(0, 3)) await markMessage(id, true);
  const next = (await listMessages(first.length)).messages.filter(({ id }) => !seen.has(id));
  // The ten that come right after, the latest first.
  expect(next.slice(0, 10).map(({ text }) => text)).toEqual(
    Array.from({ length: 10 }, (_, n) => `Number ${14 - n}`),
  );
});
