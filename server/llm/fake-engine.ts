/**
 * A scripted engine for tests and recorded eval runs. Each call to `stream`
 * takes the next scripted reply; the calls it received are kept for assertions.
 */
import type {
  AgentEngine,
  EngineEvent,
  EngineStreamOptions,
} from "@agent-native/core/agent/engine";

export type ScriptedReply =
  | { tool: unknown }
  /** The way API engines hand a tool call over: inside the whole answer. */
  | { content: unknown }
  | { text: string }
  | { error: string }
  | { refusal: true };

export interface FakeEngine extends AgentEngine {
  readonly calls: EngineStreamOptions[];
  readonly remaining: number;
}

export function createFakeEngine(script: ScriptedReply[], name = "fake"): FakeEngine {
  const queue = [...script];
  const calls: EngineStreamOptions[] = [];
  return {
    name,
    label: "Fake engine",
    defaultModel: "fake-model",
    supportedModels: ["fake-model"],
    capabilities: {
      thinking: false,
      promptCaching: false,
      vision: false,
      computerUse: false,
      parallelToolCalls: false,
    },
    calls,
    get remaining() {
      return queue.length;
    },
    async *stream(options: EngineStreamOptions): AsyncIterable<EngineEvent> {
      calls.push(options);
      const next = queue.shift();
      if (!next) throw new Error("The fake engine has no scripted reply left.");
      yield { type: "usage", inputTokens: 10, outputTokens: 5 };
      if ("error" in next) {
        yield { type: "stop", reason: "error", error: next.error };
        return;
      }
      if ("refusal" in next) {
        yield { type: "stop", reason: "refusal" };
        return;
      }
      if ("text" in next) {
        yield { type: "text-delta", text: next.text };
        yield { type: "stop", reason: "end_turn" };
        return;
      }
      const tool = options.tools[0];
      if ("content" in next) {
        yield {
          type: "assistant-content",
          parts: [
            {
              type: "tool-call",
              id: `call-${calls.length}`,
              name: tool?.name ?? "respond",
              input: next.content,
            },
          ],
        };
        yield { type: "stop", reason: "tool_use" };
        return;
      }
      yield {
        type: "tool-call",
        id: `call-${calls.length}`,
        name: tool?.name ?? "respond",
        input: next.tool,
      };
      yield { type: "stop", reason: "tool_use" };
    },
  };
}
