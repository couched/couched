/** Counts tries at logging in, signing up, connecting an assistant and writing to us, across every server the site runs on. */
// guard:allow-unscoped — nobody is signed in yet; what is counted is an address or an account, and only as a hash
import { lt, sql } from "drizzle-orm";

import { getDb, schema } from "../db/index.js";
import { ALLOWED, type Door, isShared, sameHome, SHARED } from "../domain/tries.js";
import { hashed } from "./hash.js";

const { tries } = schema;
const DAY = 24 * 60 * 60_000;

/** Counts this try. Null when it may go ahead, otherwise how long to wait, in minutes. */
export async function countTry(
  door: Door,
  from: { address: string | null; account: string | null },
  now = new Date(),
): Promise<number | null> {
  const shared = isShared(from.address);
  const address = from.address && !shared ? sameHome(from.address) : "shared";
  const account = from.account?.trim().toLowerCase() ?? "";
  const counted = ALLOWED[door].flatMap(({ of, most, windowMs }) => {
    if (of !== "address" && !account) return [];
    const what = of === "address" ? address : of === "account" ? account : `${address} ${account}`;
    const starts = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
    return [
      {
        key: hashed(`${door} ${of} ${what}`),
        starts,
        ends: starts.getTime() + windowMs,
        most: of === "address" && shared ? most * SHARED : most,
      },
    ];
  });
  if (!counted.length) return null;
  const rows = await getDb()
    .insert(tries)
    .values(counted.map(({ key, starts }) => ({ key, startsAt: starts, times: 1 })))
    .onConflictDoUpdate({
      target: [tries.key, tries.startsAt],
      set: { times: sql`${tries.times} + 1` },
    })
    .returning({ key: tries.key, times: tries.times });
  if (Math.random() < 0.01)
    await getDb()
      .delete(tries)
      .where(lt(tries.startsAt, new Date(now.getTime() - 2 * DAY)));

  const times = new Map(rows.map((row) => [row.key, row.times]));
  const waits = counted
    .filter(({ key, most }) => (times.get(key) ?? 0) > most)
    .map(({ ends }) => ends - now.getTime());
  return waits.length ? Math.max(1, Math.ceil(Math.max(...waits) / 60_000)) : null;
}
