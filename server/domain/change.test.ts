import { describe, expect, it } from "vitest";

import { changedInRoom, changeNote, editNote, stateAfterChange } from "./change.js";
import { RUTH } from "./ready-made.js";

describe("stateAfterChange", () => {
  const now = { trust: 0.5, distress: 0.5, ideation: "none" as const, disclosed: ["work", "gone"] };
  const without = {
    ...RUTH,
    hidden: { ...RUTH.hidden, risk: { ...RUTH.hidden.risk, ideationMax: "none" as const } },
  };
  it("leaves how they are with the therapist alone, and what has come out", () => {
    expect(stateAfterChange(now, RUTH, RUTH)).toEqual({ ...now, disclosed: ["work"] });
  });
  it("moves with what they now think of", () => {
    expect(stateAfterChange(now, without, RUTH).ideation).toBe("wish-dead");
  });
});

describe("changedInRoom", () => {
  const out = RUTH.unsaid[0]!;
  it("keeps their email and what they've already told you", () => {
    const after = {
      ...RUTH,
      intake: { ...RUTH.intake, email: "Other words" },
      unsaid: [{ ...out, id: "new-one" }],
    };
    const kept = changedInRoom(RUTH, after, [out.id]);
    expect(kept.intake).toEqual(RUTH.intake);
    expect(kept.unsaid.map((item) => item.id)).toEqual([out.id, "new-one"]);
  });
  it("gives them another name with another gender, also under the email", () => {
    const her = {
      ...RUTH,
      intake: { ...RUTH.intake, name: "Paul Calloway", pronouns: "he/him", email: "Rewritten" },
    };
    const { name, email } = changedInRoom(RUTH, her, []).intake;
    expect(name).toBe("Paul Calloway");
    expect(email).toBe(RUTH.intake.email.replaceAll("Ruth", "Paul"));
    expect(email).toContain("Paul");
  });
  it("lets their age, pronouns and work be changed everywhere", () => {
    const asked = { age: 25, pronouns: "they/them", occupation: "Electrician" };
    const after = { ...RUTH, intake: { ...RUTH.intake, ...asked } };
    expect(changedInRoom(RUTH, after, []).intake).toEqual({ ...RUTH.intake, ...asked });
  });
});

describe("the line in the room", () => {
  it("says what was asked for, without quotes inside quotes", () => {
    expect(changeNote("Joan", "more guarded.")).toBe("You changed Joan: “more guarded”.");
    expect(changeNote("Joan", "“angrier”")).toBe("You changed Joan: “angrier”.");
    expect(changeNote("Joan", "a man", "John")).toBe(
      "You changed Joan: “a man”. The name is now John.",
    );
  });
  it("names the parts that were rewritten", () => {
    expect(editNote("Joan", ["Defence mechanisms", "Triggers"])).toBe(
      "You changed Joan’s profile: defence mechanisms, triggers.",
    );
  });
});
