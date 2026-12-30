import { describe, expect, it } from "vitest";

import { arrivalLine } from "./sessions.js";

describe("arrivalLine", () => {
  it("says whose turn it is, and from the second session how long it has been", () => {
    expect(arrivalLine(1)).toBe("First session. You start.");
    expect(arrivalLine(3)).toBe("Session 3, a week later. You start.");
    expect(arrivalLine(2, 3)).toBe("Session 2, three weeks later. You start.");
  });
});
