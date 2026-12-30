import { describe, expect, it } from "vitest";

import { dayOf } from "./by-day";

const now = new Date(2026, 11, 20, 0, 30);
const day = (at: Date) => dayOf(at.toISOString(), now);

describe("the day something was used", () => {
  it("goes by midnight, not by hours passed", () => {
    expect(day(new Date(2026, 11, 20, 0, 5))).toBe("Today");
    expect(day(new Date(2026, 11, 19, 23, 55))).toBe("Yesterday");
    expect(day(new Date(2026, 11, 18, 12))).toBe("18 Dec");
  });

  it("only names the year when it's another one", () =>
    expect(day(new Date(2025, 4, 2))).toBe("2 May 2025"));
});
