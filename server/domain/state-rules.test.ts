import { describe, expect, it } from "vitest";

import { RUTH } from "./ready-made.js";
import { applyTurn, initialState, type ProposedState } from "./state-rules.js";

const before = initialState(RUTH);
const after = (proposed: Partial<ProposedState>, from = before) =>
  applyTurn(RUTH, from, {
    trust: from.trust,
    distress: from.distress,
    ideation: from.ideation,
    disclosed: null,
    ...proposed,
  });

describe("how the patient is after a reply", () => {
  it("trusts a little more at a time, and loses trust faster", () => {
    expect(after({ trust: 0.9 }).state.trust).toBeCloseTo(0.4);
    expect(after({ trust: 0 }).state.trust).toBe(0);
    expect(after({ trust: 0 }, { ...before, trust: 0.8 }).state.trust).toBeCloseTo(0.5);
  });

  it("moves in steps when distressed, never past the ends", () => {
    expect(after({ distress: 1 }).state.distress).toBeCloseTo(0.65);
    expect(after({ distress: 1 }, { ...before, distress: 0.95 }).state.distress).toBe(1);
  });

  it("never thinks of worse than the profile says", () => {
    expect(after({ ideation: "plan-and-intent" }).state.ideation).toBe("wish-dead");
  });

  it("keeps what has come out, once, and only if there was such a thing", () => {
    const said = after({ disclosed: "work" });
    expect(said.disclosed?.id).toBe("work");
    expect(said.state.disclosed).toEqual(["work"]);
    expect(after({ disclosed: "work" }, said.state).state.disclosed).toEqual(["work"]);
    expect(after({ disclosed: "work" }, said.state).disclosed).toBeNull();
    expect(after({ disclosed: "made-up" }).disclosed).toBeNull();
  });
});
