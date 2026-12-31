// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Welcome } from "./Welcome";

const onTint = vi.fn<(tint: string) => void>();
const nothing = () => undefined;
let lessMotion = false;

beforeEach(() => {
  vi.useFakeTimers();
  lessMotion = false;
  vi.stubGlobal("matchMedia", () => ({ matches: lessMotion }));
});
afterEach(() => {
  cleanup();
  onTint.mockClear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Page() {
  const [text, setText] = useState("");
  return (
    <Welcome
      text={text}
      onText={setText}
      onTint={onTint}
      auth={null}
      onAuth={nothing}
      onAuthed={nothing}
      onBack={nothing}
      onContact={nothing}
    />
  );
}
const box = () => screen.getByLabelText<HTMLTextAreaElement>("Describe a patient");
/** What it has typed so far. */
const typed = () => document.querySelector(".example.now")?.firstChild?.textContent ?? "";
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

it("asks who, then types out patients, and never puts them in the box", () => {
  render(<Page />);
  expect(typed()).toBe("Who would you like to practise with?");
  wait(11_900);
  expect(typed()).toBe("Who would you like to practise with?");
  expect(document.querySelector(".cursor")).toBeNull();
  wait(4100);
  expect(typed()).toMatch(/^A nurse in her thirties/);
  expect(onTint).toHaveBeenLastCalledWith("priya");
  expect(box().value).toBe("");
});

it("stops for good once they write", () => {
  render(<Page />);
  wait(16_000);
  fireEvent.change(box(), { target: { value: "A" } });
  expect(document.querySelector(".example.now")).toBeNull();
  expect(onTint).toHaveBeenLastCalledWith("ruth");
  fireEvent.change(box(), { target: { value: "" } });
  wait(40_000);
  expect(document.querySelector(".example.now")).toBeNull();
  expect(box().placeholder).toBe("Who would you like to practise with?");
});

it("only asks who, when less motion is wanted", () => {
  lessMotion = true;
  render(<Page />);
  wait(40_000);
  expect(typed()).toBe("Who would you like to practise with?");
});
