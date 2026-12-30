import { describe, expect, it } from "vitest";

import { didntComeNote, mayNotReturn, walksOut } from "./leaving.js";

describe("walking out", () => {
  it("only when they would, and never just after trusting the therapist more", () => {
    expect(walksOut(true, { before: 0.3, after: 0.05 })).toBe(true);
    expect(walksOut(true, { before: 0, after: 0 })).toBe(true);
    expect(walksOut(true, { before: 0.1, after: 0.16 })).toBe(false);
    expect(walksOut(false, { before: 0.3, after: 0 })).toBe(false);
  });
});

describe("not coming back", () => {
  const fine = {
    walkedOut: false,
    cutShort: false,
    trust: { cameIn: 0.3, now: 0.45 },
  };
  it("isn't even asked after a session that did no harm", () => {
    expect(mayNotReturn(fine)).toBe(false);
    expect(mayNotReturn({ ...fine, trust: { cameIn: 0.3, now: 0.24 } })).toBe(false);
  });
  it("is asked when they walked out, trust the therapist less, or were sent away early", () => {
    expect(mayNotReturn({ ...fine, walkedOut: true })).toBe(true);
    expect(mayNotReturn({ ...fine, trust: { cameIn: 0.3, now: 0.15 } })).toBe(true);
    expect(mayNotReturn({ ...fine, cutShort: true })).toBe(true);
  });
  it("is said plainly, when the next session would have been", () => {
    expect(didntComeNote("Ruth", 1)).toBe(
      "A week later. Ruth doesn’t come, and has stopped therapy.",
    );
    expect(didntComeNote("Ruth", 3)).toMatch(/^Three weeks later\. Ruth/);
  });
});
