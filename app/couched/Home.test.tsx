import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Home } from "./Home";

const called: string[] = [];
const waiting = new Map<string, (answer: unknown) => void>();
const LISTS: Record<string, unknown> = {
  "list-patients": { patients: [] },
  "list-coach-chats": { chats: [] },
  "list-scenes": { scenes: [] },
};
beforeEach(() => {
  called.length = 0;
  waiting.clear();
  Element.prototype.scrollTo = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal("fetch", (url: string) => {
    const name = /actions\/([\w-]+)/.exec(url)?.[1] ?? url;
    called.push(name);
    if (LISTS[name]) return Promise.resolve(Response.json(LISTS[name]));
    return new Promise<Response>((resolve) =>
      waiting.set(name, (answer) => resolve(Response.json(answer))),
    );
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keeps the buttons in its messages from being pressed in vain while a patient is being written", async () => {
  render(
    <MemoryRouter>
      <Home email="ada@example.com" onContact={() => undefined} />
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  const custom = () => screen.getByRole("button", { name: /Create a custom patient/ });
  expect(custom()).toHaveProperty("disabled", false);
  await user.click(screen.getByRole("button", { name: /Random patient/ }));
  await waitFor(() => expect(called).toContain("create-patient"));
  expect(custom()).toHaveProperty("disabled", true);
  waiting.get("create-patient")!({
    id: "p1",
    origin: "random",
    intake: {
      name: "Sam Reed",
      age: 41,
      occupation: "HGV driver",
      cameAbout: "sleep",
      email: "Hello.",
    },
    cameOut: [],
    sessions: [],
  });
  const start = await screen.findByRole("button", { name: "Start session" });
  await waitFor(() => expect(start).toHaveProperty("disabled", false));
  expect(screen.getByText("41, HGV driver")).toBeDefined();
  expect(custom()).toHaveProperty("disabled", false);
});
