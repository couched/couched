import { afterEach, expect, it, vi } from "vitest";

vi.mock("../usage/admin.js", () => ({ personExists: async () => false }));
const { adminLinks, maySignUp } = await import("./admin-sign-up.js");

afterEach(() => vi.unstubAllEnvs());

it("only lets the admin's address in with the link from the log", async () => {
  vi.stubEnv("COUCHED_ADMIN_EMAIL", "me@example.com, you@example.com");
  const [mine, yours] = await adminLinks("https://couched.example");
  const code = (link = "") => new URL(link).searchParams.get("setup");
  expect(maySignUp("Me@Example.com ", code(mine?.link))).toBe(true);
  expect(maySignUp("me@example.com", code(yours?.link))).toBe(false);
  for (const wrong of [undefined, "", "x".repeat(32), 5])
    expect(maySignUp("me@example.com", wrong)).toBe(false);
});

it("asks nobody else for anything", () => {
  vi.stubEnv("COUCHED_ADMIN_EMAIL", "me@example.com");
  expect(maySignUp("someone@example.com", undefined)).toBe(true);
});
