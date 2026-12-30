import { describe, expect, it, vi } from "vitest";

const made = vi.hoisted(() => ({ options: undefined as Record<string, unknown> | undefined }));
vi.mock(import("@agent-native/core/server"), async (original) => ({
  ...(await original()),
  createAgentChatPlugin: ((options: Record<string, unknown>) => {
    made.options = options;
    return () => undefined;
  }) as never,
}));
vi.mock("@agent-native/core/org", () => ({ getOrgContext: async () => ({ orgId: null }) }));

describe("the framework's chat", () => {
  // Loading the whole framework takes a while, more so when coverage is measured.
  it(
    "gets no tools of its own, so nothing can read the database or spend outside the limits",
    { timeout: 60_000 },
    async () => {
      await import("./agent-chat.js");
      expect(made.options).toMatchObject({
        frameworkTools: { preset: "minimal", database: "off" },
        mcp: { builtinCrossAppTools: false, externalAgents: { authenticatedReads: "off" } },
      });
    },
  );
});
