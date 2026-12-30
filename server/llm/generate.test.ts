import type { AgentEngine, EngineEvent } from "@agent-native/core/agent/engine";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { createFakeEngine } from "./fake-engine.js";
import {
  GenerateError,
  generate,
  jsonFromText,
  toToolSchema,
  UNCHANGED_ABOVE,
} from "./generate.js";

const Greeting = z.object({ message: z.string().min(1), count: z.number().int() });

const base = {
  job: "coach" as const,
  system: "You greet people.",
  messages: [{ role: "user" as const, text: "Hello" }],
  schema: Greeting,
  resultDescription: "A greeting.",
};

describe("generate", () => {
  it("returns the validated tool input", async () => {
    const engine = createFakeEngine([{ tool: { message: "Hi", count: 1 } }]);
    const result = await generate({ ...base, engine });
    expect(result.value).toEqual({ message: "Hi", count: 1 });
    expect(result.attempts).toBe(1);
    expect(result.usage).toEqual({
      inputTokens: 10,
      outputTokens: 5,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    });
    expect(engine.calls[0]?.tools.map((tool) => tool.name)).toEqual(["respond"]);
    expect(engine.calls[0]?.systemPrompt).toContain("You greet people.");
  });

  it("marks what stays the same only for engines that can reuse it", async () => {
    const system = `Rules.${UNCHANGED_ABOVE}Today.`;
    const other = createFakeEngine([{ tool: { message: "Hi", count: 1 } }]);
    await generate({ ...base, system, engine: other });
    expect(other.calls[0]?.systemPrompt).toContain("Rules.Today.");
    const claude = createFakeEngine([{ tool: { message: "Hi", count: 1 } }]);
    await generate({ ...base, system, engine: { ...claude, name: "anthropic" } });
    expect(claude.calls[0]?.systemPrompt).toContain(system);
  });

  it("reads a call handed over with the whole answer, as API engines do", async () => {
    const engine = createFakeEngine([{ content: { message: "Hi", count: 1 } }]);
    expect((await generate({ ...base, engine })).value).toEqual({ message: "Hi", count: 1 });
  });

  it("leaves room for the model to think before a short reply", async () => {
    const engine = createFakeEngine([{ tool: { message: "Hi", count: 1 } }]);
    await generate({ ...base, engine, maxOutputTokens: 700 });
    expect(engine.calls[0]?.maxOutputTokens).toBeGreaterThan(4000);
    expect(engine.calls[0]?.reasoningEffort).toBe("low");
  });

  it("retries once with the validation errors, then succeeds", async () => {
    const engine = createFakeEngine([
      { tool: { message: "", count: 1.5 } },
      { tool: { message: "Hi", count: 2 } },
    ]);
    const result = await generate({ ...base, engine });
    expect(result.attempts).toBe(2);
    const retryMessages = engine.calls[1]?.messages ?? [];
    const retryPrompt = JSON.stringify(retryMessages[retryMessages.length - 1]);
    expect(retryPrompt).toContain("message");
    expect(retryPrompt).toContain("count");
  });

  it("gives up after two invalid results", async () => {
    const engine = createFakeEngine([{ tool: { nope: true } }, { tool: { nope: true } }]);
    await expect(generate({ ...base, engine })).rejects.toMatchObject({ code: "invalid-result" });
  });

  it("accepts JSON in plain text when the model skips the tool", async () => {
    const engine = createFakeEngine([{ text: 'Sure:\n```json\n{"message":"Hi","count":3}\n```' }]);
    const result = await generate({ ...base, engine });
    expect(result.value.count).toBe(3);
  });

  it("tries once more when the provider drops the call", async () => {
    const engine = createFakeEngine([
      { error: "overloaded" },
      { tool: { message: "Hi", count: 1 } },
    ]);
    expect((await generate({ ...base, engine })).attempts).toBe(2);
  });

  it("gives up when it has taken too long, instead of starting the wait again", async () => {
    const wait = AbortSignal.timeout.bind(AbortSignal);
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => wait(20));
    let calls = 0;
    const stuck = (stop: (signal: AbortSignal) => AsyncIterable<EngineEvent>): AgentEngine => ({
      ...createFakeEngine([]),
      stream({ abortSignal }) {
        calls++;
        return stop(abortSignal);
      },
    });
    const stopped = (signal: AbortSignal) =>
      new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve()));
    const tooLong = { code: "provider-error", message: "The model took too long to answer." };
    // One that throws when it's stopped, and one, like Claude Code, that calls it an error of its own.
    const throws = stuck(async function* (signal) {
      yield { type: "text-delta", text: "Let me" };
      await stopped(signal);
      throw new Error("aborted");
    });
    const says = stuck(async function* (signal) {
      await stopped(signal);
      yield { type: "stop", reason: "error", error: "Claude Code exited with null" };
    });
    await expect(generate({ ...base, engine: throws })).rejects.toMatchObject(tooLong);
    await expect(generate({ ...base, engine: says })).rejects.toMatchObject(tooLong);
    expect(calls).toBe(2);
    vi.restoreAllMocks();
  });

  it("reports text without a result", async () => {
    const engine = createFakeEngine([{ text: "I'd rather chat." }, { text: "Still chatting." }]);
    await expect(generate({ ...base, engine })).rejects.toMatchObject({ code: "no-result" });
  });

  it("reports provider errors and refusals with their own codes", async () => {
    await expect(
      generate({
        ...base,
        engine: createFakeEngine([{ error: "overloaded" }, { error: "overloaded" }]),
      }),
    ).rejects.toMatchObject({
      code: "provider-error",
      message: "overloaded",
    });
    await expect(
      generate({ ...base, engine: createFakeEngine([{ refusal: true }]) }),
    ).rejects.toBeInstanceOf(GenerateError);
  });
});

describe("helpers", () => {
  it("finds a JSON object in text", () => {
    expect(jsonFromText('noise {"a":1} noise')).toEqual({ a: 1 });
    expect(jsonFromText("no json here")).toBeUndefined();
  });

  it("turns a Zod object into a tool schema without $schema", () => {
    const schema = toToolSchema(Greeting);
    expect(schema.type).toBe("object");
    expect(schema).not.toHaveProperty("$schema");
  });

  it("refuses non-object results", () => {
    expect(() => toToolSchema(z.string())).toThrow();
  });
});

describe("tidy", () => {
  it("turns escaped quotes and markdown asides into plain text", async () => {
    const { tidy } = await import("./generate.js");
    expect(
      tidy({ a: 'He said \\"fine\\" *(quick laugh)* and **left**.', b: ["*[pause]* Aye"] }),
    ).toEqual({
      a: 'He said "fine" (quick laugh) and left.',
      b: ["[pause] Aye"],
    });
  });
});
