import { describe, expect, it } from "vitest";

import type { StoredRef, StoredReview } from "../db/schema.js";
import { reviewView, trustWord } from "./review-view.js";
import type { SessionView } from "./views.js";

const session = {
  id: "s1",
  patientId: "p1",
  patientName: "Ruth Calloway",
  number: 2,
  minutes: 50,
  turns: [
    { idx: 0, speaker: "note", text: "Second session." },
    { idx: 1, speaker: "therapist", text: "How has the week been?" },
    { idx: 2, speaker: "patient", text: "Fine." },
  ],
} as unknown as SessionView;

const example = (
  url: string | null,
  text = "Client: I can't sleep.\nCounsellor: Nights are long.",
): StoredRef => ({
  kind: "examples",
  title: "AnnoMI",
  headingPath: "Sessions › Sleep",
  citation: "AnnoMI",
  url,
  text,
  label: "high quality",
});

const stored = (refs: Record<string, StoredRef>): StoredReview => ({
  summary: {
    risk: { level: "missed", text: "Drinking came up and wasn't asked about." },
    moments: [
      { turnIdx: 1, what: "An open start.", tryInstead: "What brings you?", example: "ex" },
    ],
    ending: "On time.",
    skill: {
      name: "Reflecting feelings",
      why: "It stayed on facts.",
      tryThis: "That sounds lonely.",
    },
    question: "What did you notice?",
    sources: [],
  },
  trust: { start: 0.3, end: 0.6 },
  cameOut: [],
  stillHolding: true,
  refs,
});

describe("trust, in words", () => {
  it.each([
    [0, "guarded"],
    [0.35, "warming up"],
    [0.55, "trusting"],
    [0.75, "open"],
  ])("%s is %s", (trust, word) => expect(trustWord(trust)).toBe(word));
});

describe("the feedback a therapist sees", () => {
  it("quotes what they said at each moment, with a real session's example", () => {
    const view = reviewView(stored({ ex: example("https://example.org/annomi") }), session);
    expect(view.moments[0]).toMatchObject({
      said: "How has the week been?",
      example: {
        client: "I can't sleep.",
        counsellor: "Nights are long.",
        url: "https://example.org/annomi",
      },
    });
    expect(view.trust).toEqual({ start: "guarded", end: "trusting" });
    expect(view.text).toContain(
      'Moment, you said "How has the week been?": An open start. Try: "What brings you?"',
    );
    expect(view.text).toContain("Risk missed: Drinking came up and wasn't asked about.");
  });

  it("makes only web addresses into links", () => {
    for (const url of ["javascript:alert(1)", "data:text/html,hi", "//example.org"])
      expect(reviewView(stored({ ex: example(url) }), session).moments[0]?.example?.url).toBeNull();
  });

  it("leaves out an example it can't split into who said what", () => {
    expect(
      reviewView(stored({ ex: example(null, "Just some text.") }), session).moments[0]?.example,
    ).toBeNull();
  });

  it("still shows feedback written before some parts were asked for", () => {
    const view = reviewView(stored({}), session);
    expect(view).toMatchObject({
      urgent: null,
      raise: null,
      skill: { id: null },
    });
    expect(view.moments[0]?.example).toBeNull();
  });
});
