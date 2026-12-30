import { describe, expect, it } from "vitest";

import { createFakeEngine } from "../llm/fake-engine.js";
import { type Suggested, suggestReplies, type SuggestInput } from "./suggester.js";

const line = (response: string) => ({ response, rationale: "It stays with the nights." });
const FIVE: Suggested = {
  cbt: line("“What goes through your mind at three?”"),
  dbt: line("Of course you're worn out."),
  personCentred: line("Long nights."),
  psychodynamic: line("I noticed you looked away."),
  general: line("Where would you like to start?"),
};
const turns: SuggestInput["turns"] = [
  { speaker: "therapist", text: "Hi Ruth." },
  { speaker: "patient", text: "I'm so worried. I'm up at three most nights.", nonverbal: "sighs" },
  { speaker: "note", text: "About five minutes left." },
];
/** What came back, and what the model was shown. */
async function suggested(extra: Partial<SuggestInput> = {}) {
  const engine = createFakeEngine([{ tool: FIVE }]);
  const { suggestions } = await suggestReplies({
    sessionNumber: 1,
    turns,
    phase: "talk",
    engine,
    ...extra,
  });
  return { suggestions, shown: JSON.stringify(engine.calls[0]) };
}

describe("suggestReplies", () => {
  it("gives a response from each of the usual points of view, in their order", async () => {
    const { suggestions } = await suggested();
    expect(suggestions.map(({ name }) => name)).toEqual([
      "CBT",
      "DBT",
      "Person-centred",
      "Psychodynamic",
      "General",
    ]);
    // The page puts its own quotation marks round it.
    expect(suggestions[0]).toMatchObject({
      say: "What goes through your mind at three?",
      why: "It stays with the nights.",
    });
  });

  it("is told how far along it is and how they seem, and leaves out the notes", async () => {
    const { shown } = await suggested();
    expect(shown).toContain("building (early sessions)");
    expect(shown).toContain("anxious/worried");
    expect(shown).toContain("*sighs* I'm so worried.");
    expect(shown).not.toContain("five minutes left");
  });

  it("reads the last 30 things said, earlier sessions included", async () => {
    const earlier = Array.from({ length: 29 }, (_, n) => ({
      speaker: n % 2 ? ("patient" as const) : ("therapist" as const),
      text: `Line ${n}.`,
    }));
    const { shown } = await suggested({
      sessionNumber: 2,
      earlier: [{ number: 1, turns: earlier }],
    });
    expect(shown).not.toContain("Line 0.");
    expect(shown).toContain("Line 1.");
    expect(shown).toContain("strong therapeutic relationship");
  });

  it("reads all of a session that ran over, and is told to use it", async () => {
    const long = Array.from({ length: 38 }, (_, n) => ({
      speaker: n % 2 ? ("patient" as const) : ("therapist" as const),
      text: `Line ${n}.`,
    }));
    const { shown } = await suggested({
      turns: long,
      earlier: [{ number: 1, turns: [{ speaker: "patient", text: "Long ago." }] }],
    });
    expect(shown).toContain("Line 0.");
    expect(shown).not.toContain("Long ago.");
    expect(shown).toContain("Use the whole conversation");
  });

  it("says so when time is up, and only then", async () => {
    expect((await suggested({ phase: "closing" })).shown).toContain("Time is up");
    expect((await suggested()).shown).not.toContain("Time is up");
  });

  it("has nothing to answer when the therapist spoke last", async () => {
    await expect(suggested({ turns: turns.slice(0, 1) })).rejects.toThrow("speak last");
  });
});
