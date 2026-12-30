import { describe, expect, it } from "vitest";

import { wayIn } from "./ways-in.js";

const OURS = new Set(["list-patients", "send-to-patient"]);
const way = (path: string) => wayIn(path, OURS);

describe("the addresses Couched answers at", () => {
  it.each([
    "/",
    "/session/abc",
    "/admin",
    "/assets/entry-9f3.js",
    "/sign-in",
    "/_agent-native/auth/login",
    "/_agent-native/auth/session",
    "/_agent-native/actions/list-patients",
    "/mcp",
    "/mcp/oauth/token",
    "/.well-known/oauth-protected-resource/mcp",
  ])("lets %s through", (path) => {
    expect(way(path)).toBe("open");
  });

  it.each([
    "/_agent-native",
    "/_agent-native/agent-chat",
    "/_agent-native/agent-chat/runs/latest",
    "/_agent-native/a2a",
    "/_agent-native/health",
    "/_agent-native/secrets",
    "/_agent-native/env-vars",
    "/_agent-native/settings",
    "/_agent-native/agent-engine/api-key",
    "/_agent-native/file-upload",
    "/_agent-native/auth/ba/change-email",
    "/_agent-native/auth/local-dev",
    "/_agent-native/mcp",
    "/_agent-native/mcp/servers",
    "/mcp/connect",
    "/.well-known/agent-card.json",
  ])("hasn't got %s", (path) => {
    expect(way(path)).toBe("closed");
  });

  it("only runs Couched's own actions, not the framework's", () => {
    expect(way("/_agent-native/actions/manage-agent-engine")).toBe("closed");
    expect(way("/_agent-native/actions/list-patients/extra")).toBe("closed");
    expect(way("/_agent-native/actions")).toBe("closed");
  });

  it.each([
    "//_agent-native/agent-chat",
    "/_agent-native//agent-chat",
    "/%5Fagent-native/agent-chat",
    "/_AGENT-NATIVE/agent-chat",
    "/%255Fagent-native/agent-chat",
    "/x/../_agent-native/agent-chat",
    "/_agent_native/agent-chat",
    "/%zz",
  ])("isn't fooled by %s", (path) => {
    expect(way(path)).toBe("closed");
  });
});
