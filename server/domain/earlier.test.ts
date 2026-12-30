import { describe, expect, it } from "vitest";

import { type EarlierSession, earlierTranscripts } from "./earlier.js";

const session = (number: number, text: string): EarlierSession => ({
  number,
  turns: [
    { speaker: "therapist", text: "Go on." },
    { speaker: "patient", text, nonverbal: "looks down" },
  ],
});
const names = { therapist: "Therapist", patient: "Ruth" };

describe("earlierTranscripts", () => {
  it("gives every word that was said, oldest first", () => {
    const text = earlierTranscripts(
      [session(2, "Second."), session(1, "Going through the sequence.")],
      names,
    );
    expect(text).toBe(
      "## Session 1\nTherapist: Go on.\nRuth: (looks down) Going through the sequence.\n\n## Session 2\nTherapist: Go on.\nRuth: (looks down) Second.",
    );
  });

  it("keeps the latest sessions when there are too many, and says so", () => {
    const text = earlierTranscripts(
      [session(1, "First."), session(2, "Second."), session(3, "Third.")],
      names,
      18,
    );
    expect(text).toContain("Third.");
    expect(text).not.toContain("First.");
    expect(text).toMatch(/^\(Session \d and before: too long ago/);
  });
});
