/**
 * Runs Couched's structured calls through a local Claude Code CLI, so someone
 * running Couched on their own machine can use their own Claude subscription
 * instead of an API key. Turned on with COUCHED_ENGINE=claude-code.
 *
 * For local use only: it spawns one `claude -p` process per call, with no
 * tools, no settings, no MCP servers and no saved session, and asks for output
 * matching the job's JSON schema. The login token comes from
 * CLAUDE_CODE_OAUTH_TOKEN (from `claude setup-token`) or, failing that, from a
 * Claude Code credentials file mounted read-only (COUCHED_CLAUDE_CREDENTIALS).
 */
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import type {
  AgentEngine,
  EngineEvent,
  EngineMessage,
  EngineStreamOptions,
} from "@agent-native/core/agent/engine";

export const CLAUDE_CODE_ENGINE_NAME = "couched-claude-code";

export interface ClaudeCodeEngineOptions {
  /** Path to the `claude` binary. */
  bin?: string;
  /** Returns the OAuth token to run with. */
  token?: () => Promise<string>;
  defaultModel: string;
}

export function createClaudeCodeEngine(options: ClaudeCodeEngineOptions): AgentEngine {
  const bin = options.bin ?? path.join(process.cwd(), "node_modules", ".bin", "claude");
  const token = options.token ?? subscriptionToken;
  return {
    name: CLAUDE_CODE_ENGINE_NAME,
    label: "Claude Code (your subscription, local only)",
    defaultModel: options.defaultModel,
    supportedModels: [options.defaultModel],
    capabilities: {
      thinking: false,
      promptCaching: false,
      vision: false,
      computerUse: false,
      parallelToolCalls: false,
    },
    async *stream(streamOptions: EngineStreamOptions): AsyncIterable<EngineEvent> {
      const tool = streamOptions.tools[0];
      if (!tool) {
        yield {
          type: "stop",
          reason: "error",
          error: "The Claude Code engine needs a result schema.",
        };
        return;
      }
      let result: CliResult;
      try {
        result = await runCli({
          bin,
          token: await token(),
          model: streamOptions.model || options.defaultModel,
          system: `${streamOptions.systemPrompt}\n\nAnswer only with the structured result: ${tool.description}`,
          schema: tool.inputSchema,
          prompt: renderConversation(streamOptions.messages),
          ...(streamOptions.reasoningEffort ? { effort: streamOptions.reasoningEffort } : {}),
          ...(streamOptions.abortSignal ? { signal: streamOptions.abortSignal } : {}),
        });
      } catch (error) {
        yield {
          type: "stop",
          reason: "error",
          error: error instanceof Error ? error.message : String(error),
        };
        return;
      }
      yield {
        type: "usage",
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        cacheReadTokens: result.cacheReadTokens,
        cacheWriteTokens: result.cacheWriteTokens,
      };
      if (result.output !== undefined) {
        yield {
          type: "tool-call",
          id: `claude-code-${Date.now()}`,
          name: tool.name,
          input: result.output,
        };
        yield { type: "stop", reason: "tool_use" };
      } else {
        yield { type: "text-delta", text: result.text };
        yield { type: "stop", reason: "end_turn" };
      }
    },
  };
}

/** The CLI takes one prompt, so the conversation goes in as a transcript. */
export function renderConversation(messages: EngineMessage[]): string {
  const turns = messages.map((message) => {
    const text = message.content
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("")
      .trim();
    return `<turn role="${message.role}">\n${text}\n</turn>`;
  });
  return `${turns.join("\n\n")}\n\nGive your result for the last user turn.`;
}

interface CliResult {
  output: unknown;
  text: string;
  /** Cached parts included. */
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

interface CliRun {
  bin: string;
  token: string;
  model: string;
  system: string;
  schema: unknown;
  prompt: string;
  /** How long to think: the same as on an API key, so patients here are the ones people will meet. */
  effort?: string;
  /** Stops it: the caller decides how long to wait (generate.ts). */
  signal?: AbortSignal;
}

export function cliArgs(run: Pick<CliRun, "model" | "system" | "schema" | "effort">): string[] {
  return [
    "-p",
    "--output-format",
    "json",
    "--model",
    run.model,
    "--tools",
    "",
    "--no-session-persistence",
    "--strict-mcp-config",
    "--disable-slash-commands",
    "--system-prompt",
    run.system,
    "--json-schema",
    JSON.stringify(run.schema),
    ...(run.effort ? ["--effort", run.effort] : []),
  ];
}

function runCli(run: CliRun): Promise<CliResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(run.bin, cliArgs(run), {
      // An empty folder, so no project instructions are picked up.
      cwd: tmpdir(),
      env: childEnv(run.token),
      stdio: ["pipe", "pipe", "pipe"],
      ...(run.signal ? { signal: run.signal } : {}),
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      try {
        resolve(parseCliOutput(stdout));
      } catch (error) {
        const detail = stderr.trim().split("\n").slice(-3).join(" ");
        reject(
          new Error(
            `Claude Code exited with ${code}${detail ? `: ${detail}` : ""} (${(error as Error).message})`,
          ),
        );
      }
    });
    child.stdin.end(run.prompt);
  });
}

export function parseCliOutput(stdout: string): CliResult {
  const parsed = JSON.parse(stdout) as {
    is_error?: boolean;
    result?: string;
    structured_output?: unknown;
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      cache_read_input_tokens?: number;
      cache_creation_input_tokens?: number;
    };
  };
  if (parsed.is_error) throw new Error(parsed.result || "Claude Code reported an error");
  const usage = parsed.usage ?? {};
  return {
    output: parsed.structured_output,
    text: parsed.result ?? "",
    inputTokens:
      (usage.input_tokens ?? 0) +
      (usage.cache_read_input_tokens ?? 0) +
      (usage.cache_creation_input_tokens ?? 0),
    outputTokens: usage.output_tokens ?? 0,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  };
}

/** Only what the CLI needs; none of the app's own secrets reach the child. */
function childEnv(token: string): NodeJS.ProcessEnv {
  const searchPath = process.env.PATH ?? ""; // guard:allow-env-credential — the executable search path, not a credential
  const home = process.env.HOME ?? tmpdir(); // guard:allow-env-credential — the home folder, not a credential
  return { PATH: searchPath, HOME: home, CLAUDE_CODE_OAUTH_TOKEN: token, DO_NOT_TRACK: "1" };
}

async function subscriptionToken(): Promise<string> {
  const direct = process.env.CLAUDE_CODE_OAUTH_TOKEN; // guard:allow-env-credential — local-only engine; the operator's own Claude Code login
  if (direct) return direct;
  const file = process.env.COUCHED_CLAUDE_CREDENTIALS; // guard:allow-env-credential — path to a read-only mounted file, not a credential
  if (!file)
    throw new Error(
      "No Claude Code login. Set CLAUDE_CODE_OAUTH_TOKEN or mount your credentials (see compose.override.example.yaml).",
    );
  const parsed = JSON.parse(await readFile(file, "utf8")) as {
    claudeAiOauth?: { accessToken?: string; expiresAt?: number };
  };
  const oauth = parsed.claudeAiOauth;
  if (!oauth?.accessToken) throw new Error("The Claude Code credentials file has no login.");
  if (oauth.expiresAt && oauth.expiresAt < Date.now()) {
    throw new Error(
      "Your Claude Code login has expired. Open Claude Code on this machine to refresh it, or set CLAUDE_CODE_OAUTH_TOKEN.",
    );
  }
  return oauth.accessToken;
}
