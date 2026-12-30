import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { AuthForm } from "./AuthForm";
import { PersonCheckKey } from "./person-check";

const sent = vi.fn<(path: string, init: RequestInit) => Promise<Response>>();
/** What the page told Turnstile, so a test can answer as it would. */
let asked: Record<string, (value?: string) => void> = {};
const turnstile = {
  render: vi.fn<(place: HTMLElement, options: Record<string, unknown>) => string>((_, options) => {
    asked = options as typeof asked;
    return "widget";
  }),
  reset: vi.fn<(id: string) => void>(),
  remove: vi.fn<(id: string) => void>(),
};

beforeEach(() => {
  sent.mockReset().mockImplementation(async () => Response.json({ ok: true }));
  vi.stubGlobal("fetch", sent);
  Object.values(turnstile).forEach((called) => called.mockClear());
  window.turnstile = turnstile;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const form = (kind: "up" | "in", siteKey: string | null) =>
  render(
    <PersonCheckKey value={siteKey}>
      <AuthForm kind={kind} onAuthed={() => undefined} onSwitch={() => undefined} />
    </PersonCheckKey>,
  );
async function send() {
  await userEvent.type(screen.getByLabelText("Email"), "someone@example.com");
  await userEvent.type(screen.getByLabelText(/Password/, { selector: "input" }), "long enough");
  await userEvent.click(screen.getByText(/^(Create account|Log in)$/, { selector: ".btn" }));
}
const tokens = () =>
  sent.mock.calls
    .filter(([path]) => path.endsWith("/register"))
    .map(([, init]) => new Headers(init.headers).get("x-person-check"));

it("asks nothing of Cloudflare when the site doesn't, or to log in", async () => {
  form("up", null);
  await send();
  cleanup();
  form("in", "key");
  await send();
  expect(turnstile.render).not.toHaveBeenCalled();
  expect(document.querySelector("script[src*=turnstile]")).toBeNull();
  expect(tokens()).toEqual([null]);
});

it("waits for the check, sends its token, and gets a new one for another try", async () => {
  form("up", "key");
  await waitFor(() => expect(turnstile.render).toHaveBeenCalled());
  await send();
  expect(tokens()).toEqual([]);

  sent.mockImplementation(async () => Response.json({ error: "Taken" }, { status: 400 }));
  asked.callback!("first");
  await waitFor(() => expect(tokens()).toEqual(["first"]));
  await screen.findByText("Taken");

  await userEvent.type(screen.getByLabelText(/Password/, { selector: "input" }), "long enough");
  await userEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(turnstile.reset).toHaveBeenCalledWith("widget");
  asked.callback!("second");
  await waitFor(() => expect(tokens()).toEqual(["first", "second"]));
});

it("says what to do when the check can't be done, and keeps the password", async () => {
  form("up", "key");
  await waitFor(() => expect(turnstile.render).toHaveBeenCalled());
  await send();
  asked["error-callback"]!();
  expect((await screen.findByRole("alert")).textContent).toContain("If something in your browser");
  expect(screen.getByLabelText<HTMLInputElement>(/Password/, { selector: "input" }).value).toBe(
    "long enough",
  );
  expect(tokens()).toEqual([]);
});
