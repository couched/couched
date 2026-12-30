/** What someone sees of their own use: today so far, and the key they brought. */
import { dayOf, nextDay } from "../domain/spending.js";
import { spentBy, standingOf } from "./limits.js";
import { unreadMessages } from "./messages.js";
import { readOwnKey } from "./own-key.js";

export interface MyUse {
  /** Micros used today on the site's money. */
  spent: number;
  /** Null when there is no limit. */
  limit: number | null;
  /** When there's more. */
  backAt: string;
  /** The end of their own key, and what it has cost them this month. */
  ownKey: { ending: string; month: number } | null;
  admin: boolean;
  /** For an admin: messages from the contact form not read yet. */
  unread: number;
}

export async function myUse(ownerEmail: string, now = new Date()): Promise<MyUse> {
  const key = await readOwnKey(ownerEmail);
  const [standing, spent] = await Promise.all([
    standingOf(ownerEmail, { ownKey: key !== null }),
    spentBy(ownerEmail, dayOf(now), false),
  ]);
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return {
    spent,
    limit: standing.admin ? null : standing.personLimit,
    backAt: nextDay(now).toISOString(),
    // The framework puts dots in front of the last four.
    ownKey: key
      ? { ending: key.last4.slice(-4), month: await spentBy(ownerEmail, month, true) }
      : null,
    admin: standing.admin,
    unread: standing.admin ? await unreadMessages() : 0,
  };
}
