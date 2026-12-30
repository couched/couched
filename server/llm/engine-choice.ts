/** Which model whoever runs the site has set up. */
export type EngineChoice = "demo" | "claude-code" | "anthropic" | "openai";

/** Null when nothing is set up yet. */
export function engineChoice(env: Record<string, string | undefined>): EngineChoice | null {
  if (env.COUCHED_ENGINE === "demo" || env.COUCHED_ENGINE === "claude-code")
    return env.COUCHED_ENGINE;
  if (env.ANTHROPIC_API_KEY) return "anthropic";
  return env.OPENAI_API_KEY ? "openai" : null;
}
