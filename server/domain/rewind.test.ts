import { describe, expect, it } from "vitest";

import { rewindClock, rewindState } from "./rewind.js";
import type { PatientState } from "./state-rules.js";

const initial: PatientState = { trust: 0.3, distress: 0.45, ideation: "none", disclosed: [] };
const current: PatientState = {
  trust: 0.6,
  distress: 0.5,
  ideation: "wish-dead",
  disclosed: ["old", "brother"],
};

describe("rewindState", () => {
  it("goes back to the last reply that stays, and un-says what came out since", () => {
    const state = rewindState({
      current,
      removed: [{ trust: 0.6, distress: 0.5, ideation: "wish-dead", disclosed: "brother" }],
      last: { trust: 0.5, distress: 0.4, ideation: "none", disclosed: null },
      initial,
    });
    expect(state).toEqual({ trust: 0.5, distress: 0.4, ideation: "none", disclosed: ["old"] });
  });

  it("goes back to how they first came in when nothing stays", () => {
    expect(
      rewindState({ current: { ...current, disclosed: [] }, removed: [], last: null, initial }),
    ).toEqual(initial);
  });
});

const talk = (replies: number) =>
  Array.from({ length: replies }, () => [{ speaker: "therapist" }, { speaker: "patient" }]).flat();

describe("rewindClock", () => {
  it("gives the minutes back", () => {
    expect(rewindClock(talk(3))).toEqual({ minutes: 12, phase: "talk" });
  });

  it("returns to the goodbye when the goodbye is taken back", () => {
    const timeUp = { speaker: "note", kind: "time-up" as const };
    expect(rewindClock([...talk(13), timeUp])).toEqual({ minutes: 50, phase: "closing" });
  });

  it("stays open when they kept talking, and closes when that is taken back too", () => {
    const timeUp = { speaker: "note", kind: "time-up" as const };
    const kept = { speaker: "note", kind: "kept-talking" as const };
    expect(rewindClock([...talk(13), timeUp, kept, ...talk(1)]).phase).toBe("talk");
    expect(rewindClock([...talk(13), timeUp]).phase).toBe("closing");
  });

  it("takes no time for a last question after time was up", () => {
    const timeUp = { speaker: "note", kind: "time-up" as const };
    const kept = { speaker: "note", kind: "kept-talking" as const };
    const asked = [...talk(13), timeUp, ...talk(2)];
    expect(rewindClock(asked)).toEqual({ minutes: 50, phase: "closing" });
    expect(rewindClock([...asked, kept, ...talk(1)])).toEqual({ minutes: 54, phase: "talk" });
  });

  it("stays open when the session was running over", () => {
    const over = { speaker: "note", kind: "running-over" as const };
    expect(rewindClock([...talk(13), over, ...talk(2)])).toEqual({
      minutes: 58,
      phase: "talk",
    });
  });
});
