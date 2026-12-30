/** A short, one-way name for something, under the site's own secret: the same every time, useless to anyone without the secret. */
import { createHmac, randomBytes } from "node:crypto";

// Without a secret set, the names change when the server restarts.
let ownSecret: string | undefined;
export const siteSecret = (): string =>
  process.env.BETTER_AUTH_SECRET || (ownSecret ??= randomBytes(32).toString("hex")); // guard:allow-env-credential — only ever used to hash with

export const hashed = (text: string): string =>
  createHmac("sha256", siteSecret()).update(text).digest("base64url");
