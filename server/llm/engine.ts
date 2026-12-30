/**
 * Which model Couched runs on. Decided by whoever runs the site, in `.env`, and
 * by nothing else: the framework also looks at settings kept for each person,
 * and one person's settings must never change what the site pays for.
 */
import {
  type AgentEngine,
  createAnthropicEngine,
  registerBuiltinEngines,
  resolveEngine,
} from "@agent-native/core/agent/engine";

import { createClaudeCodeEngine } from "./claude-code-engine.js";
import { createDemoEngine } from "./demo-engine.js";
import { engineChoice } from "./engine-choice.js";

/**
 * The Claude model Couched runs on, by its full name: the framework's usual one
 * and Claude Code's "sonnet" change when they are updated, and patients would
 * change with them. After changing it, run `pnpm evals`.
 */
export const CLAUDE_MODEL = "claude-sonnet-5-6";

/** Claude on an API key: the site's, or someone's own. */
export const claudeWith = (apiKey: string): AgentEngine =>
  Object.assign(createAnthropicEngine({ apiKey, allowEnvFallback: false }), {
    defaultModel: CLAUDE_MODEL,
  });

let chosen: Promise<AgentEngine> | undefined;

export const configuredEngine = (): Promise<AgentEngine> =>
  (chosen ??= make().catch((error: unknown) => {
    chosen = undefined;
    throw error;
  }));

async function make(): Promise<AgentEngine> {
  const env = process.env; // guard:allow-env-credential — the site's own model setup, read here and nowhere else
  switch (engineChoice(env)) {
    case "demo":
      return createDemoEngine();
    case "claude-code":
      return createClaudeCodeEngine({ defaultModel: CLAUDE_MODEL });
    case "anthropic":
      return claudeWith(env.ANTHROPIC_API_KEY ?? "");
    case "openai":
      registerBuiltinEngines(); // The web server has done this already; `pnpm evals` hasn't.
      return resolveEngine({ engineOption: "ai-sdk:openai", apiKey: env.OPENAI_API_KEY ?? "" });
    case null:
      throw new Error("No model is set up. Add one to .env (see the README).");
  }
}

/** The one named in COUCHED_MODEL, or the engine's usual one. */
export const configuredModel = (engine: AgentEngine): string =>
  process.env.COUCHED_MODEL || engine.defaultModel; // guard:allow-env-credential — a model's name, not a credential
