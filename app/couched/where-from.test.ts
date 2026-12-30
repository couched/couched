import { expect, it } from "vitest";

import { whereFrom } from "./where-from";

it("names the site someone came from, and nothing more", () => {
  expect(
    whereFrom("", "https://www.reddit.com/r/therapists/comments/1?user=ann", "couched.ai"),
  ).toBe("reddit.com");
  expect(whereFrom("?utm_source=LinkedIn", "https://www.reddit.com/", "couched.ai")).toBe(
    "linkedin",
  );
  expect(whereFrom("", "https://www.couched.ai/chat/1", "couched.ai")).toBeNull();
  expect(whereFrom("", "", "couched.ai")).toBeNull();
  expect(whereFrom("?utm_source=<script>", "", "couched.ai")).toBeNull();
});
