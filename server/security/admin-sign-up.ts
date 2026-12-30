/**
 * Emails aren't confirmed, so without this anyone could sign up with the
 * admin's address before the admin does. That address needs a link that only
 * the server's log has.
 */
// guard:allow-unscoped — asks only whether the admin's own account exists yet
import { createHmac, timingSafeEqual } from "node:crypto";

import { personExists } from "../usage/admin.js";
import { admins } from "../usage/limits.js";
import { siteSecret } from "./hash.js";

const codeFor = (email: string) =>
  createHmac("sha256", siteSecret())
    .update(`couched admin ${email}`)
    .digest("base64url")
    .slice(0, 32);

export const NEEDS_LINK =
  "This address runs the site, so signing up with it needs the link in the server’s log.";

export function maySignUp(email: string, code: unknown): boolean {
  const address = email.trim().toLowerCase();
  if (!admins().includes(address)) return true;
  const [given, right] = [
    Buffer.from(typeof code === "string" ? code : ""),
    Buffer.from(codeFor(address)),
  ];
  return given.length === right.length && timingSafeEqual(given, right);
}

/** Written to the log at startup, until they have signed up. */
export async function adminLinks(site: string): Promise<{ email: string; link: string }[]> {
  const waiting = await Promise.all(
    admins().map(async (email) => ((await personExists(email)) ? [] : [email])),
  );
  return waiting.flat().map((email) => ({ email, link: `${site}/?setup=${codeFor(email)}` }));
}
