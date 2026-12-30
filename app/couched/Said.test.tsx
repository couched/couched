import { render } from "@testing-library/react";
import { expect, it } from "vitest";

import { Said } from "./Said";

it("sets what they do apart from what they say", () => {
  const { container } = render(<Said text="*crosses arms* It's fine. *looks away*" />);
  expect([...container.querySelectorAll("em")].map((part) => part.textContent)).toEqual([
    "crosses arms",
    "looks away",
  ]);
  expect(container.textContent).toBe("crosses arms It's fine. looks away");
});

it("leaves ordinary words, and a lone asterisk, alone", () => {
  const { container } = render(<Said text="Two * three." />);
  expect(container.innerHTML).toBe("Two * three.");
});
