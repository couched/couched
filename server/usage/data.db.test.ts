import { randomUUID } from "node:crypto";

import { sql } from "drizzle-orm";
import { expect, it } from "vitest";

import { patientOf, someone } from "../../test/people.js";
import { getDb } from "../db/index.js";
import { ROWS } from "../domain/data-columns.js";
import { listTables, readTable } from "./data.js";

it("lists every table, and says which are Couched's own", async () => {
  const tables = await listTables();
  const ours = tables.filter((table) => table.ours).map(({ name }) => name);
  expect(ours).toEqual(expect.arrayContaining(["patients", "turns", "session_reviews", "people"]));
  expect(tables.find(({ name }) => name === "user")).toMatchObject({ ours: false });
});

it("shows a patient whole, and finds them by any word", async () => {
  const owner = someone();
  const id = await patientOf(owner);
  await patientOf(someone());
  const found = (await readTable("patients", { search: owner.toUpperCase() }))!;
  expect(found.total).toBe(1);
  const shown = found.columns.filter((column) => column.shown).map(({ name }) => name);
  const row = Object.fromEntries(shown.map((name, n) => [name, found.rows[0]![n]]));
  expect(row).toMatchObject({ id, owner_email: owner });
  expect(JSON.parse(row.profile!)).toHaveProperty("intake.age");
  // What a search means to Postgres is only a letter here.
  expect((await readTable("patients", { search: "%" }))!.total).toBe(0);
});

it("goes page by page, newest first", async () => {
  const owner = someone();
  for (let n = 0; n <= ROWS; n += 1) await patientOf(owner);
  const last = await patientOf(owner);
  const first = (await readTable("patients", { search: owner }))!;
  expect(first.rows).toHaveLength(ROWS);
  expect(first.rows[0]).toContain(last);
  const next = (await readTable("patients", { search: owner, from: ROWS }))!;
  expect(next.rows).toHaveLength(2);
});

it("never reads a password or a sign-in token, not even to search it", async () => {
  const secret = `secret-${randomUUID()}`;
  const id = randomUUID();
  await getDb().execute(
    sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at) VALUES (${id}, 'x', ${someone()}, true, now(), now())`,
  );
  await getDb().execute(
    sql`INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES (${id}, ${id}, 'credential', ${id}, ${secret}, now(), now())`,
  );
  const found = (await readTable("account", { search: id }))!;
  expect(found.total).toBe(1);
  expect(JSON.stringify(found.rows)).not.toContain(secret);
  expect(found.columns.find(({ name }) => name === "password")).toMatchObject({ shown: false });
  expect((await readTable("account", { search: secret }))!.total).toBe(0);
});

it("knows only tables that are there, whatever is sent as a name", async () => {
  for (const name of ["nope", "pg_shadow", 'patients"; DROP TABLE patients; --', "public.patients"])
    expect(await readTable(name)).toBeNull();
  expect(await readTable("patients")).not.toBeNull();
});
