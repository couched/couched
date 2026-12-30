/**
 * What some actions check for themselves, besides who may use them
 * (who-may.db.test.ts).
 */
import { randomUUID } from "node:crypto";

import { runWithRequestContext } from "@agent-native/core/server/request-context";
import { sql } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getDb } from "../server/db/index.js";
import { rowsOf } from "../server/db/rows.js";
import { listPatients } from "../server/patients/patients.js";
import { standingOf } from "../server/usage/limits.js";
import { listMessages } from "../server/usage/messages.js";
import { patientOf, someone } from "../test/people.js";
import contactUs from "./contact-us.js";
import deleteAccount from "./delete-account.js";
import noteWhereFrom from "./note-where-from.js";
import saveOwnKey from "./save-own-key.js";
import setPersonLimit from "./set-person-limit.js";

const ADMIN = "admin@example.com";
interface Runs<A> {
  run(args: A, ctx?: { userEmail?: string; caller: "http" }): unknown;
}
const as = async <A>(userEmail: string | null, action: Runs<A>, args: NoInfer<A>) =>
  userEmail
    ? runWithRequestContext({ userEmail }, () => action.run(args, { userEmail, caller: "http" }))
    : action.run(args, { caller: "http" });
const signedUp = async (email: string) => {
  const id = randomUUID();
  await getDb().execute(
    sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at) VALUES (${id}, 'Sam', ${email}, false, now(), now())`,
  );
};

afterEach(() => vi.unstubAllEnvs());

describe("contact us", () => {
  const message = { name: "Sam", email: "sam@example.com", text: "Hello.", website: "" };

  it("keeps a message, and the account it came from", async () => {
    const owner = someone();
    expect(await as(owner, contactUs, message)).toEqual({ sent: true });
    expect((await listMessages(0)).messages.find(({ account }) => account === owner)?.text).toBe(
      "Hello.",
    );
  });

  it("tells a robot it worked, and keeps nothing", async () => {
    const before = (await listMessages(0)).total;
    expect(await as(null, contactUs, { ...message, website: "spam.example" })).toEqual({
      sent: true,
    });
    expect((await listMessages(0)).total).toBe(before);
  });
});

describe("deleting an account", () => {
  it("needs their own email typed out, and then everything goes", async () => {
    const owner = someone();
    await patientOf(owner);
    await expect(as(owner, deleteAccount, { email: someone() })).rejects.toMatchObject({
      statusCode: 422,
    });
    expect(await listPatients(owner)).toHaveLength(1);
    expect(await as(owner, deleteAccount, { email: ` ${owner.toUpperCase()} ` })).toEqual({
      deleted: true,
    });
    expect(await listPatients(owner)).toEqual([]);
  });
});

describe("one person's limit", () => {
  it("is for an account that exists, and never pauses an admin", async () => {
    vi.stubEnv("COUCHED_ADMIN_EMAIL", ADMIN);
    const person = someone();
    const change = { email: person, limit: null, paused: true };
    await expect(as(ADMIN, setPersonLimit, change)).rejects.toMatchObject({ statusCode: 404 });
    await signedUp(person);
    await signedUp(ADMIN);
    await expect(as(ADMIN, setPersonLimit, { ...change, email: ADMIN })).rejects.toMatchObject({
      statusCode: 400,
    });
    expect(await as(ADMIN, setPersonLimit, change)).toEqual({ limit: null, paused: true });
    expect((await standingOf(person, { ownKey: false })).paused).toBe(true);
  });

  it("finds them however their email is typed", async () => {
    vi.stubEnv("COUCHED_ADMIN_EMAIL", ADMIN);
    const person = someone();
    await signedUp(person);
    const typed = { email: ` ${person.toUpperCase()} `, limit: 0, paused: true };
    await as(ADMIN, setPersonLimit, typed);
    expect((await standingOf(person, { ownKey: false })).paused).toBe(true);
  });
});

describe("their own Claude key", () => {
  it("isn't kept when the site can't keep it safely", async () => {
    vi.stubEnv("SECRETS_ENCRYPTION_KEY", "");
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    await expect(as(someone(), saveOwnKey, { key: "sk-ant-api03-x" })).rejects.toMatchObject({
      statusCode: 503,
    });
  });

  it("is turned away before it's tried when it can't be a key", async () => {
    vi.stubEnv("SECRETS_ENCRYPTION_KEY", "a".repeat(64));
    const tried = vi.spyOn(globalThis, "fetch");
    await expect(as(someone(), saveOwnKey, { key: "my password" })).rejects.toMatchObject({
      statusCode: 422,
    });
    expect(tried).not.toHaveBeenCalled();
  });
});

it("notes once where someone came from, and keeps the first", async () => {
  const owner = someone();
  await as(owner, noteWhereFrom, { from: "news.ycombinator.com" });
  await as(owner, noteWhereFrom, { from: "example.com" });
  const [row] = rowsOf<{ came_from: string }>(
    await getDb().execute(sql`SELECT came_from FROM people WHERE owner_email = ${owner}`),
  );
  expect(row?.came_from).toBe("news.ycombinator.com");
});
