import { expect, it } from "vitest";

import { someone } from "../../test/people.js";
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
