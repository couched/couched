/**
 * How often one place may try to log in, sign up or write to us. Enough for
 * someone unsure of their password, far too few to guess one. (There is no
 * resetting a password: emails aren't confirmed, so a forgotten one loses the
 * account. See "Later" in docs/SPEC.md.)
 */
const MINUTE = 60_000;

export interface Allowance {
  /** What is counted: tries by one address on one account, by one address, on one account. */
  of: "address-and-account" | "address" | "account";
  most: number;
  windowMs: number;
}

export type Door = "login" | "register" | "connect" | "contact";

export const ALLOWED: Record<Door, Allowance[]> = {
  login: [
    { of: "address-and-account", most: 20, windowMs: 15 * MINUTE },
    { of: "address", most: 60, windowMs: 15 * MINUTE },
    { of: "account", most: 100, windowMs: 60 * MINUTE },
  ],
  register: [{ of: "address", most: 10, windowMs: 60 * MINUTE }],
  connect: [{ of: "address", most: 20, windowMs: 60 * MINUTE }],
  contact: [{ of: "address", most: 10, windowMs: 24 * 60 * MINUTE }],
};

/** Behind a proxy that hides who is who, everyone shares one address, so it gets this many times more. */
export const SHARED = 20;

const DOORS: Record<string, Door> = {
  "/_agent-native/auth/login": "login",
  "/_agent-native/auth/register": "register",
  "/mcp/oauth/register": "connect",
  "/_agent-native/actions/contact-us": "contact",
};
export const doorAt = (method: string, path: string): Door | null =>
  method === "POST" ? (DOORS[path] ?? null) : null;

/** An address inside a private network is a proxy's, not a person's. */
export function isShared(address: string | null): boolean {
  if (!address) return true;
  const ip = address.replace(/^::ffff:/i, "").toLowerCase();
  return /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|f[cd][\da-f]{2}:|fe80:)/.test(
    ip,
  );
}

/** One home usually has a whole IPv6 network to itself, so all of it counts as one address. */
export function sameHome(address: string): string {
  const ip = address.replace(/^::ffff:/i, "").toLowerCase();
  if (!ip.includes(":")) return ip;
  const [front = "", back] = ip.split("::");
  const head = front ? front.split(":") : [];
  const tail = back ? back.split(":") : [];
  const zeros = back === undefined ? 0 : 8 - head.length - tail.length;
  return [...head, ...Array.from({ length: Math.max(0, zeros) }, () => "0"), ...tail]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ""))
    .join(":");
}
