/**
 * The one way Couched calls a model for structured output.
 *
 * Each call goes to the model whoever runs the site has set up (engine.ts), or
 * to Claude on the person's own key, offers it a
 * single `respond` tool whose input schema is the result we need, validates
 * what comes back with Zod, and retries once with the validation errors when it
 * doesn't fit. Tests pass a fake engine instead.
 *
 * Every call made for someone signed in goes through the meter (server/usage):
 * it may refuse, it picks whose key pays, and it writes down what the call cost.
 *
 * Why not the agent loop: a patient turn must update hidden state under rules
 * enforced in code (see server/domain/state-rules.ts). That is one structured
 * call per turn, not an agent deciding which tools to use. See
 * docs/decisions/001-structured-calls.md.
 */
import type { AgentEngine, EngineMessage } from "@agent-native/core/agent/engine";
import { z } from "zod";

import { type Tokens, keyTrouble } from "../domain/spending.js";
import { openCall } from "../usage/meter.js";
import { configuredEngine, configuredModel } from "./engine.js";
import { patienceLeft, TOOK_TOO_LONG } from "./patience.js";

export type Job = "patient" | "creator" | "coach" | "feedback" | "safety" | "judge";

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export interface GenerateOptions<T> {
  job: Job;
  /** Put what stays the same between calls first, then UNCHANGED_ABOVE, then the rest: what is above it costs a twentieth when it's sent again within five minutes. */
  system: string;
  messages: ChatTurn[];
  schema: z.ZodType<T>;
  /** What the result is, for the tool description the model reads. */
  resultDescription: string;
  maxOutputTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
  /** Override the configured engine, for tests and evals. */
  engine?: AgentEngine;
  model?: string;
}

export type Usage = Tokens;
export const NO_USAGE: Readonly<Usage> = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
};

export interface GenerateResult<T> {
  value: T;
  engine: string;
  model: string;
  attempts: number;
  usage: Usage;
  ms: number;
}

export type GenerateErrorCode =
  | "no-result"
  | "invalid-result"
  | "provider-error"
  | "refused"
  | "aborted"
  | "own-key";

export class GenerateError extends Error {
  constructor(
    readonly code: GenerateErrorCode,
    message: string,
    readonly details: { job: Job; engine?: string; model?: string; issues?: string[] },
  ) {
    super(message);
    this.name = "GenerateError";
  }
}

/** The mark the Anthropic engine splits a prompt at (SYSTEM_PROMPT_CACHE_SPLIT in the framework, which doesn't export it). Other engines don't know it, so it's taken out for them. */
export const UNCHANGED_ABOVE = "\u200b";
const SPLITS = ["anthropic", "builder"];

const RESPOND_TOOL = "respond";
const MAX_ATTEMPTS = 2;
/** Models think before they answer, and that counts towards the same limit: without room for it a short reply comes back empty. */
const THINKING_ROOM = 6000;
/** Talking has to feel like talking; judging may take longer. */
const EFFORT: Record<Job, "low" | "medium"> = {
  patient: "low",
  creator: "low",
  coach: "low",
  feedback: "medium",
  safety: "medium",
  judge: "medium",
};
/** Passing faults, worth one more go: the provider dropped the call, or the model answered without a result. */
const WORTH_RETRYING: GenerateErrorCode[] = ["provider-error", "no-result"];

export async function generate<T>(options: GenerateOptions<T>): Promise<GenerateResult<T>> {
  const call = options.engine ? null : await openCall();
  const started = Date.now();
  const usage: Usage = { ...NO_USAGE };
  let engine: AgentEngine | undefined;
  let model = "";
  let outcome = "ok";
  try {
    engine = options.engine ?? call?.engine ?? (await configuredEngine());
    // COUCHED_MODEL is about the site's model; their own key is always Claude.
    model =
      options.model ??
      (options.engine || call?.engine ? engine.defaultModel : configuredModel(engine));
    return await answer(options, engine, model, usage, started);
  } catch (error) {
    outcome = error instanceof GenerateError ? error.code : "error";
    // On their own key, a refused key or an empty account is theirs to fix.
    const trouble =
      call?.engine && error instanceof GenerateError && error.code === "provider-error"
        ? keyTrouble(error.message)
        : null;
    if (!trouble) throw error;
    outcome = "own-key";
    throw new GenerateError("own-key", trouble, { job: options.job, model });
  } finally {
    await call?.finish({
      job: options.job,
      engine: engine?.name ?? "none",
      model,
      tokens: usage,
      outcome,
      ms: Date.now() - started,
    });
  }
}

/** Asks, checks the result against its schema, and asks once more if it doesn't fit. */
async function answer<T>(
  options: GenerateOptions<T>,
  engine: AgentEngine,
  model: string,
  usage: Usage,
  started: number,
): Promise<GenerateResult<T>> {
  const inputSchema = toToolSchema(options.schema);
  const system = SPLITS.includes(engine.name)
    ? options.system
    : options.system.replaceAll(UNCHANGED_ABOVE, "");
  const context = { job: options.job, engine: engine.name, model };

  const messages: EngineMessage[] = options.messages.map((turn) => ({
    role: turn.role,
    content: [{ type: "text", text: turn.text }],
  }));

  const patience = patienceLeft();
  let issues: string[] = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let outcome: Awaited<ReturnType<typeof callOnce>>;
    try {
      outcome = await callOnce(engine, {
        model,
        system: `${system}\n\nAnswer only by calling the \`${RESPOND_TOOL}\` tool once.`,
        messages,
        tool: { name: RESPOND_TOOL, description: options.resultDescription, inputSchema },
        maxOutputTokens: options.maxOutputTokens,
        temperature: options.temperature,
        signal: options.signal,
        patience,
        usage,
        context,
      });
    } catch (error) {
      if (!(error instanceof GenerateError) || !WORTH_RETRYING.includes(error.code)) throw error;
      console.warn(
        `[generate] ${options.job}, attempt ${attempt} of ${MAX_ATTEMPTS}: ${error.code}: ${error.message}`,
      );
      if (attempt === MAX_ATTEMPTS || patience.aborted) throw error;
      continue;
    }

    const parsed = options.schema.safeParse(outcome.input);
    if (parsed.success) {
      return {
        value: tidy(parsed.data),
        engine: engine.name,
        model,
        attempts: attempt,
        usage,
        ms: Date.now() - started,
      };
    }

    issues = parsed.error.issues.map(
      (issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`,
    );
    // Show the model what it sent and what was wrong, then ask again.
    messages.push(
      {
        role: "assistant",
        content: [{ type: "text", text: JSON.stringify(outcome.input ?? outcome.text) }],
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `That result didn't match the schema:\n${issues.join("\n")}\nCall \`${RESPOND_TOOL}\` again with a corrected result.`,
          },
        ],
      },
    );
  }

  throw new GenerateError(
    "invalid-result",
    `The ${options.job} result didn't match its schema after ${MAX_ATTEMPTS} attempts.`,
    {
      ...context,
      issues,
    },
  );
}

interface CallInput {
  model: string;
  system: string;
  messages: EngineMessage[];
  tool: {
    name: string;
    description: string;
    inputSchema: { type: "object"; [key: string]: unknown };
  };
  maxOutputTokens?: number | undefined;
  temperature?: number | undefined;
  signal?: AbortSignal | undefined;
  /** When everyone has waited long enough, however many attempts that took. */
  patience: AbortSignal;
  usage: Usage;
  context: { job: Job; engine: string; model: string };
}

/** One model round trip. Returns the tool input, or JSON found in plain text. */
async function callOnce(
  engine: AgentEngine,
  input: CallInput,
): Promise<{ input: unknown; text: string }> {
  const { patience } = input;
  const signal = input.signal ? AbortSignal.any([input.signal, patience]) : patience;

  let text = "";
  let toolInput: unknown;
  let found = false;
  try {
    const stream = engine.stream({
      model: input.model,
      systemPrompt: input.system,
      // A copy, so retries appended later don't rewrite what this call was sent.
      messages: [...input.messages],
      tools: [input.tool],
      abortSignal: signal,
      reasoningEffort: EFFORT[input.context.job],
      ...(input.maxOutputTokens === undefined
        ? {}
        : { maxOutputTokens: input.maxOutputTokens + THINKING_ROOM }),
      ...(input.temperature === undefined ? {} : { temperature: input.temperature }),
    });
    for await (const event of stream) {
      if (event.type === "text-delta") text += event.text;
      else if (event.type === "tool-call" && event.name === input.tool.name && !found) {
        toolInput = event.input;
        found = true;
      } else if (event.type === "assistant-content" && !found) {
        // API engines hand the call over here, with the whole answer, rather than as its own event.
        for (const part of event.parts) {
          if (part.type !== "tool-call" || part.name !== input.tool.name || found) continue;
          toolInput = part.input;
          found = true;
        }
      } else if (event.type === "usage") {
        input.usage.inputTokens += event.inputTokens;
        input.usage.outputTokens += event.outputTokens;
        input.usage.cacheReadTokens += event.cacheReadTokens ?? 0;
        input.usage.cacheWriteTokens += event.cacheWriteTokens ?? 0;
      } else if (event.type === "stop") {
        if (event.reason === "refusal") {
          throw new GenerateError("refused", "The model refused this request.", input.context);
        }
        if (event.reason === "error" && !signal.aborted) {
          throw new GenerateError(
            "provider-error",
            event.error ?? "The model provider returned an error.",
            input.context,
          );
        }
      }
    }
    // An engine that was stopped may end quietly, or call it an error of its own.
    if (!found) signal.throwIfAborted();
  } catch (error) {
    if (error instanceof GenerateError) throw error;
    if (patience.aborted) throw new GenerateError("provider-error", TOOK_TOO_LONG, input.context);
    if (signal.aborted)
      throw new GenerateError("aborted", "The request was cancelled.", input.context);
    throw new GenerateError(
      "provider-error",
      error instanceof Error ? error.message : String(error),
      input.context,
    );
  }

  if (found) return { input: toolInput, text };
  const fromText = jsonFromText(text);
  if (fromText !== undefined) return { input: fromText, text };
  throw new GenerateError("no-result", "The model answered without a result.", input.context);
}

/** Models sometimes answer in text despite the tool. Accept a JSON object there. */
export function jsonFromText(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const candidate = (fenced?.[1] ?? text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) return undefined;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

/** JSON Schema for a tool input. Providers need an object at the root. */
export function toToolSchema(schema: z.ZodType): { type: "object"; [key: string]: unknown } {
  const json = z.toJSONSchema(schema, { target: "draft-7", unrepresentable: "any" }) as Record<
    string,
    unknown
  >;
  const { $schema: _ignored, ...rest } = json;
  if (rest.type !== "object") throw new Error("A structured result must be an object.");
  return rest as { type: "object"; [key: string]: unknown };
}

/**
 * Models sometimes leave JSON escapes or markdown in text fields: \"quotes\",
 * *(laughs)*, **bold**. Every string in a result comes out as plain text.
 */
export function tidy<T>(value: T): T {
  if (typeof value === "string") {
    return value
      .replace(/\\"/g, '"')
      .replace(/\*{1,2}([([][^*\n]{1,120}[)\]])\*{1,2}/g, "$1")
      .replace(/\*\*([^*\n]{1,200})\*\*/g, "$1")
      .replace(/"{2,}/g, '"') as T;
  }
  if (Array.isArray(value)) return value.map(tidy) as T;
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, tidy(inner)])) as T;
  return value;
}
