import { describe, expect, it } from "vitest";

import { matches } from "./search";

const leo = ["Leo Marsden", "16, year 11 student", "having stopped going in to school"];

describe("looking through a list", () => {
  it("finds the start of any word, in any order", () => {
    expect(matches("mars", ...leo)).toBe(true);
    expect(matches("school leo", ...leo)).toBe(true);
    expect(matches("16", ...leo)).toBe(true);
  });

  it("needs every word, and not the middle of one", () => {
    expect(matches("leo nurse", ...leo)).toBe(false);
    expect(matches("arsden", ...leo)).toBe(false);
  });

  it("ignores capitals, accents and apostrophes", () => {
    expect(matches("sinead", "Sinéad O’Brien")).toBe(true);
    expect(matches("OBRIEN", "Sinéad O’Brien")).toBe(true);
  });

  it("finds everything before anything is typed", () => expect(matches("  ", ...leo)).toBe(true));
});
