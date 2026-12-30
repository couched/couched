// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { GrowingText } from "./GrowingText";

beforeEach(() => {
  // As tall as it has lines, at 20 pixels each.
  Object.defineProperty(HTMLTextAreaElement.prototype, "scrollHeight", {
    configurable: true,
    get(this: HTMLTextAreaElement) {
      return this.value.split("\n").length * 20;
    },
  });
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLTextAreaElement.prototype, "scrollHeight");
  vi.unstubAllGlobals();
});
const box = () => screen.getByRole<HTMLTextAreaElement>("textbox");

it("is measured where the browser can't do it", () => {
  vi.stubGlobal("CSS", { supports: () => false });
  const { rerender } = render(<GrowingText aria-label="Reply" defaultValue={"one\ntwo"} />);
  expect(box().style.height).toBe("40px");
  fireEvent.input(box(), { target: { value: "one\ntwo\nthree" } });
  expect(box().style.height).toBe("60px");
  rerender(<GrowingText key="new" aria-label="Reply" value="" onChange={() => undefined} />);
  expect(box().style.height).toBe("20px");
});

it("is left alone where it can", () => {
  vi.stubGlobal("CSS", { supports: () => true });
  render(<GrowingText aria-label="Reply" defaultValue={"one\ntwo"} />);
  expect(box().style.height).toBe("");
});
