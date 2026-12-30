import { describe, expect, it } from "vitest";

import { cliArgs, parseCliOutput, renderConversation } from "./claude-code-engine.js";

describe("Claude Code engine", () => {
  it("renders the conversation as a transcript ending on the last turn", () => {
    const prompt = renderConversation([
      { role: "user", content: [{ type: "text", text: "Hello, Ruth." }] },
      { role: "assistant", content: [{ type: "text", text: "Hi." }] },
      { role: "user", content: [{ type: "text", text: "How was the week?" }] },
    ]);
    expect(prompt).toContain('<turn role="assistant">\nHi.\n</turn>');
    expect(prompt.indexOf("How was the week?")).toBeGreaterThan(prompt.indexOf("Hi."));
  });

  it("asks for the model by name, and for as much thinking as the job gets", () => {
    const args = cliArgs({ model: "claude-x", system: "Be Ruth.", schema: {}, effort: "low" });
    expect(args[args.indexOf("--model") + 1]).toBe("claude-x");
    expect(args[args.indexOf("--effort") + 1]).toBe("low");
    expect(cliArgs({ model: "claude-x", system: "", schema: {} })).not.toContain("--effort");
  });

  it("reads the structured output and counts cached input", () => {
    const out = parseCliOutput(
      JSON.stringify({
        is_error: false,
        result: "{}",
        structured_output: { reply: "Hi" },
        usage: { input_tokens: 2, cache_creation_input_tokens: 900, output_tokens: 10 },
      }),
    );
    expect(out.output).toEqual({ reply: "Hi" });
    expect(out.inputTokens).toBe(902);
  });

  it("turns a CLI error into an exception", () => {
    expect(() =>
      parseCliOutput(JSON.stringify({ is_error: true, result: "Not logged in" })),
    ).toThrow("Not logged in");
  });
});
