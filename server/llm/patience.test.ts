import { afterEach, expect, it, vi } from "vitest";

import { patienceLeft, withPatience } from "./patience.js";

afterEach(() => vi.restoreAllMocks());

it("is one wait for a whole request, and a new one for the next", async () => {
  const inOne = () =>
    withPatience(async () => {
      const first = patienceLeft();
      await Promise.resolve();
      return [first, patienceLeft()];
    });
  const [a, b] = await inOne();
  const [c] = await inOne();
  expect(a).toBe(b);
  expect(c).not.toBe(a);
  expect(patienceLeft()).not.toBe(patienceLeft());
});

it("ends before Cloudflare would give up", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout");
  await withPatience(async () => patienceLeft());
  expect(timeout.mock.calls).toEqual([[expect.any(Number)]]);
  expect(timeout.mock.calls[0]![0]).toBeLessThanOrEqual(95_000);
});
