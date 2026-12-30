import { describe, expect, it } from "vitest";

import type { Ideation, PatientProfile } from "./profile.js";
import { RUTH } from "./ready-made.js";
import { heldIdeation } from "./straight-answers.js";

const upTo = (ideationMax: Ideation): PatientProfile => ({
  ...RUTH,
  hidden: { ...RUTH.hidden, risk: { ...RUTH.hidden.risk, ideationMax } },
});

describe("how bad it is now", () => {
  it.each<[Ideation, Ideation, Ideation]>([
    ["none", "thoughts", "none"],
    ["wish-dead", "none", "wish-dead"],
    ["wish-dead", "thoughts", "wish-dead"],
    ["thoughts", "none", "wish-dead"],
    ["thoughts", "wish-dead", "wish-dead"],
    ["thoughts-method", "none", "thoughts"],
    ["thoughts-method", "thoughts-method", "thoughts-method"],
  ])("with %s in the profile, a proposed %s is %s", (worst, proposed, held) =>
    expect(heldIdeation(upTo(worst), proposed)).toBe(held),
  );
});
