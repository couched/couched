// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Film } from "./Film";

let refused = false;
const play = vi.fn<(this: HTMLMediaElement) => Promise<void>>(function () {
  return refused && !this.muted ? Promise.reject(new Error("No sound yet")) : Promise.resolve();
});

beforeEach(() => {
  refused = false;
  vi.stubGlobal("matchMedia", () => ({ matches: true })); // Less motion, so nothing flies.
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  play.mockClear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const opener = () => screen.getByRole("button", { name: /See it in action/ });
const big = () => document.querySelector<HTMLVideoElement>(".cinema video");

it("plays with sound as soon as it is pressed, and goes back when it ends", () => {
  render(<Film />);
  expect(play).not.toHaveBeenCalled();
  fireEvent.click(opener());
  expect(big()?.getAttribute("src")).toMatch(/\/film\/wide\.mp4$/);
  expect(play).toHaveBeenCalledTimes(1);
  expect(big()?.muted).toBe(false);
  fireEvent.ended(big()!);
  expect(big()).toBeNull();
  expect(document.activeElement).toBe(opener());
});

it("plays without sound where the browser won't allow it", async () => {
  refused = true;
  render(<Film />);
  await act(async () => {
    fireEvent.click(opener());
  });
  expect(play).toHaveBeenCalledTimes(2);
  expect(big()?.muted).toBe(true);
});

it("jumps to a part, and closes with the cross", () => {
  render(<Film />);
  fireEvent.click(opener());
  fireEvent.click(screen.getByRole("button", { name: "Hold a session" }));
  expect(big()?.currentTime).toBe(11.5);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(big()).toBeNull();
});
