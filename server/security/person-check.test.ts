import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { isPerson, personCheck } from "./person-check.js";

const CHECK = { siteKey: "public", secret: "private" };
const cloudflare = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const says = (body: unknown, status = 200) =>
  cloudflare.mockResolvedValue(Response.json(body, { status }));
beforeEach(() => {
  vi.stubGlobal("fetch", cloudflare);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  cloudflare.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("is off without keys, and won't run with half of them", () => {
  expect(personCheck({})).toBeNull();
  expect(personCheck({ COUCHED_TURNSTILE_SITE_KEY: " ", COUCHED_TURNSTILE_SECRET: "" })).toBeNull();
  expect(
    personCheck({ COUCHED_TURNSTILE_SITE_KEY: "public", COUCHED_TURNSTILE_SECRET: "private" }),
  ).toEqual(CHECK);
  expect(() => personCheck({ COUCHED_TURNSTILE_SITE_KEY: "public" })).toThrow("Set both");
});

it("asks Cloudflare about the token and where it came from", async () => {
  says({ success: true, "error-codes": [] });
  expect(await isPerson(CHECK, "token", "203.0.113.9")).toBe("yes");
  const [url, init] = cloudflare.mock.calls[0]!;
  expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
  expect(JSON.parse(init.body as string)).toEqual({
    secret: "private",
    response: "token",
    remoteip: "203.0.113.9",
  });
});

it("turns away a token that is missing, far too long, made up or used before", async () => {
  expect(await isPerson(CHECK, undefined, null)).toBe("no");
  expect(await isPerson(CHECK, "x".repeat(3000), null)).toBe("no");
  expect(cloudflare).not.toHaveBeenCalled();
  for (const code of ["invalid-input-response", "timeout-or-duplicate"]) {
    says({ success: false, "error-codes": [code] });
    expect(await isPerson(CHECK, "token", null), code).toBe("no");
  }
});

it("doesn't blame the person when Cloudflare is down or our key is wrong", async () => {
  says({ success: false, "error-codes": ["invalid-input-secret"] });
  expect(await isPerson(CHECK, "token", null)).toBe("unknown");
  cloudflare.mockRejectedValue(new Error("no network"));
  expect(await isPerson(CHECK, "token", null)).toBe("unknown");
  cloudflare.mockResolvedValue(new Response("<html>", { status: 502 }));
  expect(await isPerson(CHECK, "token", null)).toBe("unknown");
});
