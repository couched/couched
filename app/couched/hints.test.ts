import { describe, expect, it } from "vitest";

import { coachAsks, hintsFor, practiceAsks } from "./hints";

const labels = (...args: Parameters<typeof hintsFor>) =>
  hintsFor(...args).map((hint) => hint.label);

describe("hintsFor", () => {
  it("offers nothing before there's an account to use it with", () => {
    expect(hintsFor({ at: "away" })).toEqual([]);
  });

  it("only fills the box when the hint would make or change a patient", () => {
    expect(hintsFor({ at: "describing" }).every((hint) => "fill" in hint)).toBe(true);
    expect(hintsFor({ at: "home", patient: "Graham", practised: true })).toContainEqual({
      label: "Change Graham",
      fill: "Make Graham more guarded",
    });
  });

  it("shows how different a new patient can be made, and changes nothing by itself", () => {
    const hints = hintsFor({ at: "made", patient: "Graham" });
    expect(hints.every((hint) => "fill" in hint && hint.fill.includes("Graham"))).toBe(true);
  });

  it("doesn't offer to change a patient when there isn't one", () => {
    expect(
      labels({ at: "home", patient: null, practised: false }).some((label) =>
        label.startsWith("Change"),
      ),
    ).toBe(false);
  });
});

describe("coachAsks", () => {
  const now = {
    status: "open" as const,
    phase: "talk" as const,
    number: 1,
    replies: 0,
    first: "Hamza",
  };

  it("offers points of view once there's something to look at", () => {
    expect(coachAsks(now).pointOfView).toBeNull();
    expect(coachAsks({ ...now, replies: 2 }).pointOfView?.ask("IFS")).toBe(
      "How am I doing so far from an IFS point of view?",
    );
    expect(
      coachAsks({ ...now, status: "ended", replies: 2 }).pointOfView?.ask("Person-centred"),
    ).toBe("How did I do from a person-centred point of view?");
    expect(coachAsks({ ...now, replies: 2 }).pointOfView?.ask("CBT")).toBe(
      "How am I doing so far from a CBT point of view?",
    );
  });

  it("follows the session from the first words to the goodbye", () => {
    expect(coachAsks(now).questions[0]).toBe("How do I start?");
    expect(coachAsks({ ...now, number: 2 }).questions).toContain(
      "What should I pick up from last time?",
    );
    expect(coachAsks({ ...now, replies: 9, phase: "closing" }).questions[0]).toBe(
      "How do I end this well?",
    );
  });
});

describe("changing the patient from the Coach's panel", () => {
  const now = {
    status: "open" as const,
    phase: "talk" as const,
    number: 1,
    replies: 2,
    first: "Hamza",
  };
  it("is offered while you're talking, not once they're leaving or gone", () => {
    expect(coachAsks(now).change?.first).toBe("Hamza");
    expect(coachAsks({ ...now, replies: 0 }).change?.first).toBe("Hamza");
    expect(coachAsks({ ...now, phase: "closing" }).change).toBeUndefined();
    expect(coachAsks({ ...now, status: "ended" }).change).toBeUndefined();
  });
  it("suggests changing a fact only before anything has been said", () => {
    const older = "10 years older";
    expect(coachAsks({ ...now, replies: 0 }).change?.ways).toContain(older);
    expect(coachAsks({ ...now, number: 2, replies: 0 }).change?.ways).not.toContain(older);
    expect(coachAsks(now).change?.ways).not.toContain(older);
  });
});

describe("practiceAsks", () => {
  const scene = { tried: false, secret: false, name: "Leanne", rated: true };
  it("keeps the skill a secret when they asked for any", () => {
    expect(
      practiceAsks({ ...scene, secret: true }).questions.some((question) =>
        question.includes("skill"),
      ),
    ).toBe(false);
    expect(practiceAsks(scene).questions).toContain("What does this skill ask of me?");
  });
  it("talks about the reply once there is one", () => {
    expect(practiceAsks({ ...scene, tried: true }).pointOfView?.ask("DBT")).toBe(
      "How was my reply from a DBT point of view?",
    );
    expect(practiceAsks({ ...scene, tried: true, rated: false }).questions).not.toContain(
      "Why was it rated like that?",
    );
  });
});
