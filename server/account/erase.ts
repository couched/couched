/**
 * Deletes someone's account, and with it everything kept about them: ours, and
 * the framework's own records (their login, assistants they connected,
 * settings). What stays is what each AI call cost and whether they were paused,
 * under a one-way name instead of their email (server/account/gone.ts), so the
 * site's spending still adds up and coming back doesn't start them afresh.
 */
import { sql, type SQL } from "drizzle-orm";

import { getDb, schema } from "../db/index.js";
import { rowsOf } from "../db/rows.js";
import { goneAs, leaving, left, nothingNew } from "./gone.js";

/**
 * The columns that say whose a row is, in our tables and the framework's 150
 * or so. Asking the database for them, instead of naming tables here, means a
 * framework update can't quietly add one we forget.
 */
const WHOSE =
  "^(email|[a-z_]+_email|owner|account|recipient|created_by|updated_by|invited_by|principal_id|user_id|[a-z_]*scope_id|scope_key|session_id)$";

/** Every way Postgres can keep an email or an id: a framework update could pick another one. */
const WORDS = sql`('text', 'varchar', 'bpchar', 'citext', 'uuid')`;

/**
 * What somebody typed as their address in the contact form. Anyone can type
 * anyone's, so it doesn't say whose the message is; its `account` does.
 */
const ONLY_TYPED = { table: "contact_messages", column: "email" };

export async function eraseAccount(ownerEmail: string): Promise<void> {
  const email = ownerEmail.trim().toLowerCase();
  await getDb().transaction(async (tx) => {
    const list = async <T>(query: SQL): Promise<T[]> => rowsOf<T>(await tx.execute(query));
    await nothingNew(tx, email);

    await tx
      .update(schema.modelCalls)
      .set({ ownerEmail: goneAs(email) })
      .where(sql`lower(${schema.modelCalls.ownerEmail}) = ${email}`);
    const [person] = await tx
      .select({ paused: schema.people.paused })
      .from(schema.people)
      .where(sql`lower(${schema.people.ownerEmail}) = ${email}`);

    const users = await list<{ id: string }>(
      sql`SELECT id FROM "user" WHERE lower(email) = ${email}`,
    );
    const names = sql.join(
      [email, ...users.map(({ id }) => id.toLowerCase())].map((name) => sql`${name}`),
      sql`, `,
    );
    // Every account gets a workspace of its own. One that somebody else is in too is theirs to keep.
    const alone = await list<{ org_id: string }>(
      sql`SELECT org_id FROM org_members GROUP BY org_id HAVING bool_and(lower(email) = ${email})`,
    );

    const columns = await list<{ table_name: string; column_name: string }>(sql`
      SELECT c.table_name, c.column_name FROM information_schema.columns c
      JOIN information_schema.tables t USING (table_schema, table_name)
      WHERE c.table_schema = current_schema() AND t.table_type = 'BASE TABLE' AND c.udt_name IN ${WORDS} AND c.column_name ~ ${WHOSE}`);
    for (const { table_name: table, column_name: column } of columns) {
      if (table === ONLY_TYPED.table && column === ONLY_TYPED.column) continue;
      await tx.execute(
        sql`DELETE FROM ${sql.identifier(table)} WHERE lower(${sql.identifier(column)}::text) IN (${names})`,
      );
    }
    for (const { org_id: id } of alone)
      await tx.execute(sql`DELETE FROM organizations WHERE id = ${id}`);
    // Settings are kept under a key that starts with whose they are.
    await tx.execute(sql`DELETE FROM settings WHERE starts_with(lower(key), ${`u:${email}:`})`);
    await leaving(tx, email, person?.paused ?? false);
  });
  await left(email);
}
