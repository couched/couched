/**
 * Whether it's a person signing up or writing to us, and not a robot:
 * Cloudflare Turnstile. The page gets a token from Cloudflare and sends it
 * along; here Cloudflare is asked whether that token is good. Off unless whoever
 * runs the site sets both keys, so a copy at home needs nothing from Cloudflare.
 */
const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
/** Where the page puts the token. */
export const PERSON_HEADER = "x-person-check";
/** Where the page gets its script and shows its question. */
export const CHALLENGES = "https://challenges.cloudflare.com";
const PATIENCE_MS = 8000;
/** Cloudflare's tokens are never longer. */
const LONGEST = 2048;

export interface PersonCheck {
  /** Public: the page needs it. */
  siteKey: string;
  secret: string;
}

/** Null when it is off. */
export function personCheck(
  env: Record<string, string | undefined> = process.env, // guard:allow-env-credential — the site's own keys, read here and nowhere else
): PersonCheck | null {
  const siteKey = env.COUCHED_TURNSTILE_SITE_KEY?.trim();
  const secret = env.COUCHED_TURNSTILE_SECRET?.trim();
  if (!siteKey !== !secret)
    throw new Error(
      "Set both COUCHED_TURNSTILE_SITE_KEY and COUCHED_TURNSTILE_SECRET, or neither.",
    );
  return siteKey && secret ? { siteKey, secret } : null;
}

/** "unknown" when Cloudflare couldn't be asked, or doesn't know our own key: that isn't the person's fault. */
export async function isPerson(
  { secret }: PersonCheck,
  token: string | undefined,
  address: string | null,
): Promise<"yes" | "no" | "unknown"> {
  if (!token || token.length > LONGEST) return "no";
  try {
    const answer = await fetch(VERIFY, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, response: token, ...(address ? { remoteip: address } : {}) }),
      signal: AbortSignal.timeout(PATIENCE_MS),
    });
    const said = (await answer.json()) as { success?: unknown; "error-codes"?: unknown };
    if (said.success === true) return "yes";
    const codes = Array.isArray(said["error-codes"]) ? said["error-codes"] : [];
    const ours = ["internal-error", "invalid-input-secret", "missing-input-secret"];
    if (!codes.length || codes.some((code) => ours.includes(String(code)))) {
      console.warn(`[people] Turnstile didn’t check anyone: ${codes.join(", ") || answer.status}`);
      return "unknown";
    }
    return "no";
  } catch (error) {
    console.warn("[people] Couldn’t reach Turnstile:", error instanceof Error ? error.message : "");
    return "unknown";
  }
}
