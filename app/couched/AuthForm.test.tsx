import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { AuthForm } from "./AuthForm";

const sent = vi.fn<() => Promise<Response>>();
beforeEach(() => {
  sent.mockReset().mockResolvedValue(Response.json({ ok: true }));
  vi.stubGlobal("fetch", sent);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function fillIn(kind: "up" | "in", password: string) {
  render(<AuthForm kind={kind} onAuthed={() => undefined} onSwitch={() => undefined} />);
  await userEvent.type(screen.getByLabelText("Email"), "someone@example.com");
  await userEvent.type(screen.getByLabelText(/Password/, { selector: "input" }), password);
  await userEvent.click(
    screen.getByRole("button", { name: kind === "up" ? "Create account" : "Log in" }),
  );
}

it("says a new password is too short before sending it, and leaves it to be added to", async () => {
  await fillIn("up", "7-chars");
  expect(screen.getByRole("alert").textContent).toBe(
    "Use at least 8 characters for your password.",
  );
  expect(screen.getByLabelText<HTMLInputElement>(/Password/, { selector: "input" }).value).toBe(
    "7-chars",
  );
  expect(sent).not.toHaveBeenCalled();
});

it("sends one that is just long enough", async () => {
  await fillIn("up", "8-chars-");
  expect(sent).toHaveBeenCalled();
});

it("doesn't hold someone logging in to the rule for new passwords", async () => {
  await fillIn("in", "short");
  expect(sent).toHaveBeenCalled();
});
