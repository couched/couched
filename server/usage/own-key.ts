/**
 * Someone's own Claude API key. The framework encrypts it (AES-256-GCM) before
 * it is stored; it is only ever read here, to make their own calls, and never
 * sent back to the browser.
 */
import type { AgentEngine } from "@agent-native/core/agent/engine";
import { deleteAppSecret, readAppSecret, writeAppSecret } from "@agent-native/core/secrets";

import { AccountGone, stillHere } from "../account/gone.js";
import { getDb } from "../db/index.js";
import { keyTrouble } from "../domain/spending.js";
import { claudeWith } from "../llm/engine.js";

// Not ANTHROPIC_API_KEY: the framework would find that by itself, and the meter decides whose key a call uses.
const place = (ownerEmail: string) => ({
  key: "COUCHED_OWN_CLAUDE_KEY",
  scope: "user" as const,
  scopeId: ownerEmail,
});

/** Without a secret of its own, a site would encrypt with one that can be worked out. Better to keep no keys at all. */
export function canKeepKeys(): boolean {
  return !!(process.env.SECRETS_ENCRYPTION_KEY || process.env.BETTER_AUTH_SECRET); // guard:allow-env-credential — only whether the site's own encryption secret is set
}

export const readOwnKey = (ownerEmail: string) => readAppSecret(place(ownerEmail));
export const removeOwnKey = (ownerEmail: string) => deleteAppSecret(place(ownerEmail));
export async function saveOwnKey(ownerEmail: string, key: string): Promise<void> {
  await writeAppSecret({
    ...place(ownerEmail),
    value: key,
    label: "Your Claude key",
    provider: "anthropic",
  });
  // The framework writes it by itself, so this looks afterwards.
  try {
    await getDb().transaction((tx) => stillHere(tx, ownerEmail));
  } catch (error) {
    if (error instanceof AccountGone) await removeOwnKey(ownerEmail);
    throw error;
  }
}

/** Never falls back to the site's key. */
export const engineWith = claudeWith;

/** Tries a key with one tiny message. Null when it works, otherwise what to do about it. */
export async function tryKey(
  key: string,
  engine: AgentEngine = engineWith(key),
): Promise<string | null> {
  const patience = AbortSignal.timeout(20_000);
  try {
    const stream = engine.stream({
      model: engine.defaultModel,
      systemPrompt: "Answer with one word.",
      messages: [{ role: "user", content: [{ type: "text", text: "Say yes." }] }],
      tools: [],
      abortSignal: patience,
      reasoningEffort: "low",
      maxOutputTokens: 200,
    });
    for await (const event of stream) {
      if (event.type === "stop" && event.reason === "error")
        return (
          keyTrouble(event.error ?? "") ??
          "Claude couldn’t be reached to check the key. Try again in a minute."
        );
    }
    // One that was stopped for taking too long may end quietly, having proved nothing.
    patience.throwIfAborted();
    return null;
  } catch (error) {
    return (
      keyTrouble(error instanceof Error ? error.message : String(error)) ??
      "Claude couldn’t be reached to check the key. Try again in a minute."
    );
  }
}
