import { renderToReadableStream } from "react-dom/server.browser";
import { expect, it, vi } from "vitest";

import { reactsOwn } from "./react-scripts.js";

vi.mock("react-dom/server.browser", { spy: true });

it("looks again when it didn't work the first time, and then only once", async () => {
  vi.mocked(renderToReadableStream).mockRejectedValueOnce(new Error("Too slow."));
  await expect(reactsOwn()).rejects.toThrow("Too slow.");
  expect((await reactsOwn()).timing).toContain("$RT");
  await reactsOwn();
  expect(renderToReadableStream).toHaveBeenCalledTimes(2);
});
