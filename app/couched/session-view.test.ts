import { describe, expect, it } from "vitest";

import type { SessionView, Step } from "./api";
import { applyStep, palette } from "./session-view";

const session: SessionView = {
  id: "s1",
  patientId: "p1",
  patientName: "Ruth Calloway",
  about: "58, teacher",
  cameAbout: "",
  email: "Hi",
  number: 1,
  status: "open",
  walkedOut: false,
  stopped: false,
  phase: "talk",
  minutes: 0,
  clock: "0:00",
  evaluations: [],
  coachNotes: [],
  previousSessionId: null,
  turns: [{ idx: 0, speaker: "note", text: "First session. You start.", nonverbal: null }],
};
const step = (overrides: Partial<Step>): Step => ({
  therapistIdx: 1,
  events: [],
  walkedOut: false,
  phase: "talk",
  minutes: 4,
  clock: "0:04",
  ...overrides,
});

describe("applyStep", () => {
  it("numbers what was said the way the server does", () => {
    const next = applyStep(
      session,
      "Hello",
      step({
        events: [
          { kind: "patient", text: "Hi.", nonverbal: null },
          { kind: "note", text: "About fifteen minutes left." },
        ],
      }),
    );
    expect(next.turns.map((turn) => [turn.idx, turn.speaker])).toEqual([
      [0, "note"],
      [1, "therapist"],
      [2, "patient"],
      [3, "note"],
    ]);
  });

  it("adds nothing when the message never reached the patient", () => {
    const next = applyStep(
      session,
      "this is about me",
      step({ therapistIdx: null, events: [{ kind: "coach", text: "Pausing." }], minutes: 0 }),
    );
    expect(next.turns).toEqual(session.turns);
  });

  it("marks the session ended", () => {
    expect(
      applyStep(
        session,
        null,
        step({
          therapistIdx: null,
          phase: "ended",
          events: [{ kind: "note", text: "Ruth leaves." }],
        }),
      ).status,
    ).toBe("ended");
  });
});

it("gives a patient the same colours every time", () => {
  expect(palette("abc")).toBe(palette("abc"));
});
