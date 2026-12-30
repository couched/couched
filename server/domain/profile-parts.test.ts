import { describe, expect, it } from "vitest";

import { editedParts, ProfileEdits, profileParts, withEdits } from "./profile-parts.js";
import { PatientProfile } from "./profile.js";
import { RUTH } from "./ready-made.js";

const edit = (edits: ProfileEdits, disclosed: string[] = [], profile = RUTH) =>
  PatientProfile.parse(withEdits(profile, edits, disclosed, "thoughts-method"));
const deeper = RUTH.unsaid.map(({ content }) => content);

describe("rewriting a profile", () => {
  it("changes nothing when every part is sent back as it was", () => {
    expect(edit(profileParts(RUTH, []))).toEqual(RUTH);
    expect(edit({})).toEqual(RUTH);
  });

  it("writes every part where it was read from", () => {
    const parts = profileParts(RUTH, []);
    for (const [name, value] of Object.entries(parts)) {
      if (["difficulty", "suicide", "attempts", "selfHarm"].includes(name)) continue;
      const other = Array.isArray(value) ? ["Something else"] : "Something else";
      const after = edit({ [name]: other });
      expect(profileParts(after, []), name).toEqual({ ...parts, [name]: other });
      expect(editedParts(RUTH, after, []), name).toHaveLength(1);
    }
    const { hidden } = edit({ difficulty: "expert", attempts: "past", selfHarm: "current" });
    expect(hidden.difficulty).toBe("expert");
    expect(hidden.risk.history).toMatchObject({ attempts: "past", selfHarm: "current" });
  });

  it("keeps the age, the pronouns and the job beside their name in step", () => {
    const { intake } = edit({ demographics: "31-year-old Polish man", work: "Chef, works nights" });
    expect(intake).toMatchObject({ age: 31, pronouns: "he/him", occupation: "Chef" });
    const more = `${RUTH.hidden.work} She hates the new head.`;
    expect(edit({ work: more }).intake.occupation).toBe(RUTH.intake.occupation);
  });

  it("goes no further into suicide than any patient, unless they were there already", () => {
    expect(edit({ suicide: "plan-and-intent" }).hidden.risk.ideationMax).toBe("thoughts-method");
    const { risk } = RUTH.hidden;
    const severe = {
      ...RUTH,
      hidden: { ...RUTH.hidden, risk: { ...risk, ideationMax: "intent-no-plan" as const } },
    };
    expect(edit({ trauma: "None" }, [], severe).hidden.risk.ideationMax).toBe("intent-no-plan");
  });

  it("may leave anything blank but the name", () => {
    expect(ProfileEdits.safeParse({ name: "  " }).success).toBe(false);
    expect(ProfileEdits.safeParse({ trauma: "", defences: [] }).success).toBe(true);
  });
});

describe("rewriting the deeper issues", () => {
  it("knows one that was reworded as the same one, and a new one as new", () => {
    const { unsaid } = edit({ deeper: [`${deeper[0]} Still.`, ...deeper.slice(1), "Pregnant."] });
    expect(unsaid.map(({ id }) => id)).toEqual(["work", "falling-out", "helen", "added-1"]);
  });

  it("leaves what they have already said alone", () => {
    expect(edit({ deeper: [] }, ["work"]).unsaid).toEqual([RUTH.unsaid[0]]);
    expect(edit({ deeper }, ["work"]).unsaid).toEqual(RUTH.unsaid);
  });

  it("takes the same line written twice as one", () => {
    expect(edit({ deeper: ["Pregnant.", "Pregnant."] }).unsaid).toHaveLength(1);
  });
});
