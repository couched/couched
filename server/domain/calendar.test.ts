import { expect, it } from "vitest";

import { laterBy } from "./calendar.js";

it.each([
  [1, "a week later"],
  [3, "three weeks later"],
  [12, "12 weeks later"],
])("%i is %s", (weeks, words) => expect(laterBy(weeks)).toBe(words));
