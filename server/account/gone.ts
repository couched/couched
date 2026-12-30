/**
 * Someone who deleted their account isn't new when they come back with the same
 * email: what they spent today still counts, and a pause still holds. Only a
 * one-way name for the email is kept, never the email.
 *
 * It also says when they left. Something they asked for just before can still
 * be waiting for the AI, and what it brings back must not be kept: it would
 * belong to whoever signs up with that email next.
 */
import { AsyncLocalStorage } from "node:async_hooks";

import { eq, sql } from "drizzle-orm";

import { getDb, schema } from "../db/index.js";
import { hashed } from "../security/hash.js";

/** What someone's AI calls are kept under once they have gone. */
export const goneAs = (email: string): string =>
  `deleted:${hashed(`gone ${email.trim().toLowerCase()}`)}`;

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Whether this email was paused when its account was deleted. */
export async function pausedBefore(
  email: string,
  db: Pick<Db, "select"> = getDb(),
): Promise<boolean> {
  const [row] = await db
    .select({ paused: schema.gone.paused })
    .from(schema.gone)
    .where(eq(schema.gone.key, goneAs(email)))
    .limit(1);
  return row?.paused ?? false;
}

/** The admin lets them go on: a pause from before they left no longer holds either. */
export async function forgetPause(email: string): Promise<void> {
  await getDb()
    .update(schema.gone)
    .set({ paused: false })
    .where(eq(schema.gone.key, goneAs(email)));
}

/** The account was deleted while this was being done for it. Nothing is kept. */
export class AccountGone extends Error {
  constructor() {
    super("This account has been deleted.");
    this.name = "AccountGone";
  }
}

const asked = new AsyncLocalStorage<{ at: number }>();

/** Remembers when somebody asked for this, for `stillHere`. */
export const askedNow = <T>(work: () => Promise<T>): Promise<T> =>
  asked.run({ at: Date.now() }, work);

const place = (email: string) => sql`hashtextextended(${goneAs(email)}, 0)`;

/**
 * Before keeping anything new for someone: throws if they deleted their account
 * after asking for it. Until the transaction ends, they can't.
 */
export async function stillHere(tx: Tx, email: string): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock_shared(${place(email)})`);
  const since = asked.getStore()?.at;
  if (since === undefined) return;
  const [row] = await tx
    .select({ leftAt: schema.gone.leftAt })
    .from(schema.gone)
    .where(eq(schema.gone.key, goneAs(email)))
    .limit(1);
  if (row && row.leftAt.getTime() >= since) throw new AccountGone();
}

/** For deleting an account: waits for whatever is being kept for them right now, and holds up the rest. */
export const nothingNew = (tx: Tx, email: string) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(${place(email)})`);

/** Longer than it takes to finish deleting. */
const A_MOMENT = 10_000;

/** The last thing in deleting an account. Until `left`, nothing asked for in their name is kept at all. */
export async function leaving(tx: Tx, email: string, paused: boolean): Promise<void> {
  const leftAt = new Date(Date.now() + A_MOMENT);
  await tx
    .insert(schema.gone)
    .values({ key: goneAs(email), paused, leftAt })
    .onConflictDoUpdate({
      target: schema.gone.key,
      set: { leftAt, ...(paused ? { paused } : {}) },
    });
}

/** Once the account is gone for good: whoever comes back with the email from here on is welcome. */
export async function left(email: string): Promise<void> {
  await getDb()
    .update(schema.gone)
    .set({ leftAt: new Date() })
    .where(eq(schema.gone.key, goneAs(email)));
}
