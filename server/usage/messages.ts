/** Messages from the contact form: from anyone, signed in or not, to whoever runs the site. */
// guard:allow-unscoped — they are written to the admin, who alone can read them (requireAdmin in the actions)
import { randomUUID } from "node:crypto";

import { count, desc, eq, gte, sql } from "drizzle-orm";

import { stillHere } from "../account/gone.js";
import { getDb, schema } from "../db/index.js";
import { tooMany } from "../domain/messages.js";
import { dayOf } from "../domain/spending.js";

const { contactMessages } = schema;

export interface Message {
  id: string;
  name: string;
  email: string;
  text: string;
  /** The account it was sent from; null when they weren't signed in. */
  account: string | null;
  read: boolean;
  at: string;
}

/** Keeps a message, or says why it can't be taken now. */
export async function keepMessage(message: {
  name: string;
  email: string;
  text: string;
  account: string | null;
}): Promise<string | null> {
  return getDb().transaction(async (tx) => {
    if (message.account) await stillHere(tx, message.account);
    // One at a time, so a hundred at once can't all be the first.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('couched-messages'))`);
    const [today] = await tx
      .select({
        inAll: count(),
        fromThem: sql<string>`count(*) FILTER (WHERE lower(${contactMessages.email}) = ${message.email.toLowerCase()})`,
      })
      .from(contactMessages)
      .where(gte(contactMessages.createdAt, dayOf(new Date())));
    const no = tooMany({ fromThem: Number(today?.fromThem ?? 0), inAll: today?.inAll ?? 0 });
    if (no) return no;
    await tx.insert(contactMessages).values({ id: randomUUID(), ...message });
    return null;
  });
}

const PAGE = 10;

/**
 * Unread ones first, then the latest. Reading one moves it down, so the next
 * page can't start where the last one ended: it is everything from the top,
 * with room for a page more than are already shown.
 */
export async function listMessages(
  shown: number,
): Promise<{ messages: Message[]; total: number; unread: number }> {
  const [rows, [counts]] = await Promise.all([
    getDb()
      .select()
      .from(contactMessages)
      .orderBy(contactMessages.read, desc(contactMessages.createdAt))
      .limit(shown + PAGE),
    getDb()
      .select({
        total: count(),
        unread: sql<string>`count(*) FILTER (WHERE NOT ${contactMessages.read})`,
      })
      .from(contactMessages),
  ]);
  return {
    total: counts?.total ?? 0,
    unread: Number(counts?.unread ?? 0),
    messages: rows.map(({ createdAt, ...message }) => ({
      ...message,
      at: createdAt.toISOString(),
    })),
  };
}

export async function unreadMessages(): Promise<number> {
  const [row] = await getDb()
    .select({ n: count() })
    .from(contactMessages)
    .where(eq(contactMessages.read, false));
  return row?.n ?? 0;
}

export async function markMessage(id: string, read: boolean): Promise<void> {
  await getDb().update(contactMessages).set({ read }).where(eq(contactMessages.id, id));
}

export async function deleteMessage(id: string): Promise<void> {
  await getDb().delete(contactMessages).where(eq(contactMessages.id, id));
}
