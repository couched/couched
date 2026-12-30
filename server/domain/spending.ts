/**
 * What AI calls cost, and when someone has to wait for tomorrow. Money is
 * counted in micros, millionths of a dollar, so small calls add up exactly.
 */

export const MICROS = 1_000_000;

/** Dollars per million tokens: input, output, input read from the cache, input written to it. */
interface Price {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** From platform.claude.com/docs, "Pricing". Claude Code also takes just "sonnet", "opus" or "haiku". */
const PRICES: [RegExp, Price][] = [
  [/fable-5[.-]2/, { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 }],
  [/opus-5[.-][56]|^opus$/, { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 }],
  [/sonnet-5|^sonnet$/, { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 }],
  [/haiku-5[.-]5|^haiku$/, { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 }],
];

export interface Tokens {
  /** The whole prompt, cached parts included. */
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

/** What a call cost, or null for a model whose price isn't known here. */
export function costOf(model: string, tokens: Tokens): number | null {
  const price = PRICES.find(([name]) => name.test(model.toLowerCase()))?.[1];
  if (!price) return null;
  const fresh = Math.max(0, tokens.inputTokens - tokens.cacheReadTokens - tokens.cacheWriteTokens);
  // Dollars per million tokens is the same number as micros per token.
  return Math.round(
    fresh * price.input +
      tokens.outputTokens * price.output +
      tokens.cacheReadTokens * price.cacheRead +
      tokens.cacheWriteTokens * price.cacheWrite,
  );
}

/** What applies until the admin page says otherwise. */
export const DEFAULT_LIMITS = { person: MICROS / 2, site: 10 * MICROS };

/** A call isn't priced until it's done, so one that is running counts as this much: about what the dearest cost. */
export const RUNNING = 100_000;

/** Ending a session may go this far over: nobody should be stuck in one. */
export const TO_FINISH = 100_000;

/** The daily limit that applies to one person: their own if they were given one, otherwise everyone's. A site without an admin has none. */
export function personLimit(input: {
  anyAdmin: boolean;
  own: number | null | undefined;
  everyone: number | null;
}): number | null {
  return input.anyAdmin ? (input.own ?? input.everyone) : null;
}

export type Refusal = "limit" | "site-limit" | "paused";

export interface Standing {
  paused: boolean;
  admin: boolean;
  /** They pay for it themselves. */
  ownKey: boolean;
  /** Null: no limit. */
  personLimit: number | null;
  personSpent: number;
  siteLimit: number | null;
  siteSpent: number;
  /** It only brings to an end what they had begun. */
  finishing: boolean;
}

/** Why the next AI call can't be made, or null when it can. */
export function refusal(standing: Standing): Refusal | null {
  if (standing.paused && !standing.admin) return "paused";
  if (standing.ownKey || standing.admin) return null;
  const over = standing.finishing ? TO_FINISH : 0;
  if (standing.personLimit !== null && standing.personSpent >= standing.personLimit + over)
    return "limit";
  if (standing.siteLimit !== null && standing.siteSpent >= standing.siteLimit + over)
    return "site-limit";
  return null;
}

/** Days begin at midnight UTC, for everyone. */
export function dayOf(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}
export function nextDay(now: Date): Date {
  return new Date(dayOf(now).getTime() + 86_400_000);
}

/** "$0.50", "$10", "less than $0.01". */
export function dollars(micros: number): string {
  if (micros > 0 && micros < 10_000) return "less than $0.01";
  const amount = micros / MICROS;
  return `$${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
}

/** The emails named in COUCHED_ADMIN_EMAIL, separated by commas. */
export function adminsFrom(setting: string | undefined): string[] {
  return (setting ?? "")
    .split(/[,\s]+/)
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.includes("@"));
}

/** What's wrong with a pasted key, before it's tried; null when it looks like one. */
export function wrongKey(key: string): string | null {
  if (key.startsWith("sk-ant-oat"))
    return "That’s a Claude subscription login. It only works when you run Couched on your own computer. Here it needs an API key.";
  if (key.startsWith("sk-ant-admin"))
    return "That’s an admin key. Create an ordinary API key instead.";
  if (!/^sk-ant-[\w-]{20,}$/.test(key))
    return "That doesn’t look like a Claude API key. They start with “sk-ant-”.";
  return null;
}

/** Why a call on someone's own key failed, in words they can act on; null when it wasn't the key. */
export function keyTrouble(message: string): string | null {
  if (/credit balance|billing|purchase credits/i.test(message))
    return "Your Claude account has no credit left. Add some in the Claude Console, then try again.";
  if (/usage limit|spend(ing)? limit|specified API/i.test(message))
    return "Your Claude key has reached the spend limit you set. Raise it in the Claude Console, or carry on when it resets.";
  if (/\b401\b|\b403\b|authentication|invalid x-api-key|api key|permission/i.test(message))
    return "Claude didn’t accept your key. It may have been deleted. Paste a new one.";
  return null;
}
