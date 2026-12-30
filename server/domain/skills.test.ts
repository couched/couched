import { describe, expect, it } from "vitest";

import { comingUp } from "./skills.js";

describe("comingUp", () => {
  it("puts what feedback keeps suggesting first, the most recent on a tie", () => {
    expect(comingUp(["ending", "suicide", "repair", "suicide"])).toEqual([
      { id: "suicide", times: 2 },
      { id: "ending", times: 1 },
      { id: "repair", times: 1 },
    ]);
  });
});
