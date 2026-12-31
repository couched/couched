/**
 * How much AI each person, and the whole site, may use in a day.
 *
 * Limits are on once an admin is named in COUCHED_ADMIN_EMAIL, which is what a
 * public site does. Running Couched for yourself, there are none.
 */
import { and, eq, gte, inArray, lt, ne, or, sql } from "drizzle-orm";

import { forgetPause, goneAs, pausedBefore, stillHere } from "../account/gone.js";
import { getDb, schema } from "../db/index.js";
import {
  adminsFrom,
  dayOf,
  DEFAULT_LIMITS,
  personLimit,
  type Standing,
} from "../domain/spending.js";

const { modelCalls, people, siteLimits } = schema;

/** The outcome of a call that is still going. */
export const RUNNING_CALL = "running";
type Db = Pick<ReturnType<typeof getDb>, "select">;

export function admins(): string[] {
  return adminsFrom(process.env.COUCHED_ADMIN_EMAIL); // guard:allow-env-credential — who runs this site, not a credential
}
export const isAdmin = (email: string): boolean => admins().includes(email.toLowerCase());

export interface Limits {
  /** Micros a day; null means no limit. */
  person: number | null;
  site: number | null;
}

export async function currentLimits(db: Db = getDb()): Promise<Limits> {
  if (!admins().length) return { person: null, site: null };
  const [row] = await db.select().from(siteLimits).where(eq(siteLimits.id, "site")).limit(1);
  return row ? { person: row.personMicros, site: row.siteMicros } : DEFAULT_LIMITS;
}

export async function setLimits(limits: Limits): Promise<void> {
  const values = { personMicros: limits.person, siteMicros: limits.site, updatedAt: new Date() };
  await getDb()
    .insert(siteLimits)
    .values({ id: "site", ...values })
    .onConflictDoUpdate({ target: siteLimits.id, set: values });
}

/** Null for `daily`: the same limit as everyone. */
export async function setPersonLimit(
  ownerEmail: string,
  daily: number | null,
  paused: boolean,
): Promise<void> {
  const values = { dailyMicros: daily, paused, updatedAt: new Date() };
  await getDb()
    .insert(people)
    .values({ ownerEmail, ...values })
    .onConflictDoUpdate({ target: people.ownerEmail, set: values });
  if (!paused) await forgetPause(ownerEmail);
}

/**
 * A call is written down as it starts, at the most it may cost, and corrected
 * when it ends. One that never ends, because the server stopped or the
 * bookkeeping failed, goes on counting as that.
 */
const total = sql<string>`coalesce(sum(${modelCalls.costMicros}), 0)`;

/** Where someone came from, noted once, when they sign up. */
export async function setCameFrom(ownerEmail: string, cameFrom: string): Promise<void> {
  await getDb().transaction(async (tx) => {
    await stillHere(tx, ownerEmail);
    await tx.insert(people).values({ ownerEmail, cameFrom }).onConflictDoNothing();
  });
}

/** What one person has used since a moment, on the site's money or on their own key, also before they deleted an account with the same email. */
export async function spentBy(
  ownerEmail: string,
  since: Date,
  ownKey: boolean,
  db: Db = getDb(),
): Promise<number> {
  const [row] = await db
    .select({ total })
    .from(modelCalls)
    .where(
      and(
        inArray(modelCalls.ownerEmail, [ownerEmail, goneAs(ownerEmail)]),
        eq(modelCalls.ownKey, ownKey),
        gte(modelCalls.createdAt, since),
      ),
    );
  return Number(row?.total ?? 0);
}

/** No request waits for the AI longer than this (server/llm/patience.ts gives up before). */
const STILL_GOING_MS = 2 * 60_000;

/**
 * What to tell someone they have used since a moment. Without the calls going on
 * right now: those count as the most they could cost, about ten times what they
 * turn out to, and the number would jump up and fall back.
 */
export async function shownAsSpent(ownerEmail: string, since: Date): Promise<number> {
  const [row] = await getDb()
    .select({ total })
    .from(modelCalls)
    .where(
      and(
        inArray(modelCalls.ownerEmail, [ownerEmail, goneAs(ownerEmail)]),
        eq(modelCalls.ownKey, false),
        gte(modelCalls.createdAt, since),
        or(
          ne(modelCalls.outcome, RUNNING_CALL),
          lt(modelCalls.createdAt, new Date(Date.now() - STILL_GOING_MS)),
        ),
      ),
    );
  return Number(row?.total ?? 0);
}

/** What the site has paid for since a moment. */
async function spentBySite(since: Date, db: Db): Promise<number> {
  // guard:allow-unscoped — the whole site's total, which is what its limit is on
  const [row] = await db
    .select({ total })
    .from(modelCalls)
    .where(and(eq(modelCalls.ownKey, false), gte(modelCalls.createdAt, since)));
  return Number(row?.total ?? 0);
}

/** Where someone stands right now. */
export async function standingOf(
  ownerEmail: string,
  options: { ownKey: boolean; finishing?: boolean; db?: Db },
): Promise<Standing> {
  const db = options.db ?? getDb();
  const today = dayOf(new Date());
  const limits = await currentLimits(db);
  const [own] = await db.select().from(people).where(eq(people.ownerEmail, ownerEmail)).limit(1);
  return {
    paused: (own?.paused ?? false) || (await pausedBefore(ownerEmail, db)),
    admin: isAdmin(ownerEmail),
    ownKey: options.ownKey,
    personLimit: personLimit({
      anyAdmin: admins().length > 0,
      own: own?.dailyMicros,
      everyone: limits.person,
    }),
    personSpent: await spentBy(ownerEmail, today, false, db),
    siteLimit: limits.site,
    siteSpent: limits.site === null ? 0 : await spentBySite(today, db),
    finishing: options.finishing ?? false,
  };
}
