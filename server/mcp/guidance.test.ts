import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { MCP_GUIDANCE } from "./guidance.js";

const exposed = readdirSync("actions")
  .filter(
    (file) => file.endsWith(".ts") && /mcpTool: true/.test(readFileSync(`actions/${file}`, "utf8")),
  )
  .map((file) => file.replace(/\.ts$/, ""));

describe("MCP_GUIDANCE", () => {
  it("only names tools an outside assistant really has", () => {
    const named =
      MCP_GUIDANCE.match(
        /\b(?:list|create|start|send|suggest|evaluate|say|take|end|review|how|get|search|answer)-[a-z]+(?:-[a-z]+)*/g,
      ) ?? [];
    expect(named.length).toBeGreaterThan(10);
    expect([...new Set(named)].filter((name) => !exposed.includes(name))).toEqual([]);
  });
});
