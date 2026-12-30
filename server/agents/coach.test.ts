import { describe, expect, it } from "vitest";

import { createFakeEngine } from "../llm/fake-engine.js";
import { type CoachTurn, coachTurn, sanitise } from "./coach.js";

const patients = [
  {
    id: "p1",
    name: "Ruth Pennington",
    oneLine: "52, school librarian.",
    sessions: 1,
    inSession: false,
  },
];
const turn = (overrides: Partial<CoachTurn>): CoachTurn => ({
  reply: "",
  action: "none",
  description: null,
  patientId: null,
  change: null,
  skill: null,
  sources: [],
  ...overrides,
});

describe("sanitise", () => {
  it("drops a patient id that isn't in the list", () => {
    const result = sanitise(turn({ action: "delete_patient", patientId: "someone-else" }), {
      patients,
      room: null,
    });
    expect(result.action).toBe("none");
    expect(result.reply).toBe("Which patient do you mean?");
  });

  it("never says someone is being deleted: they are asked first, and not in the Coach's box beside a session", () => {
    const asked = turn({ action: "delete_patient", patientId: "p1", reply: "Deleting Ruth now." });
    expect(sanitise(asked, { patients, room: null })).toMatchObject({
      action: "delete_patient",
      patientId: "p1",
      reply: "",
    });
    const room = {
      patientId: "p1",
      patientName: "Ruth Pennington",
      number: 1,
      transcript: "",
      earlier: "",
    };
    const inside = sanitise(asked, { patients, room });
    expect(inside.action).toBe("none");
    expect(inside.reply).toContain("Press ⋯ at the top");
  });

  it("needs a description to create from one", () => {
    expect(
      sanitise(turn({ action: "create_from_description", description: "  " }), {
        patients,
        room: null,
      }).action,
    ).toBe("none");
    const ok = sanitise(
      turn({ action: "create_from_description", description: " a nurse with panic attacks " }),
      { patients, room: null },
    );
    expect(ok).toMatchObject({
      action: "create_from_description",
      description: "a nurse with panic attacks",
    });
  });

  it("only talks, or ends the session, during an aside", () => {
    const room = {
      patientId: "p1",
      patientName: "Ruth Pennington",
      number: 1,
      transcript: "You: Hello",
      earlier: "",
    };
    expect(
      sanitise(turn({ action: "create_random", reply: "Sure" }), { patients, room }),
    ).toMatchObject({ action: "none", reply: "Sure" });
    expect(sanitise(turn({ action: "end_session" }), { patients, room }).action).toBe(
      "end_session",
    );
    // Whoever is named, it's the one in the room who changes.
    expect(
      sanitise(
        turn({ action: "change_patient", patientId: "someone-else", change: " more guarded " }),
        { patients, room },
      ),
    ).toMatchObject({ action: "change_patient", patientId: "p1", change: "more guarded" });
    expect(sanitise(turn({ action: "change_patient", reply: "" }), { patients, room }).action).toBe(
      "none",
    );
  });

  it("shows what a change did, and never says it itself: it can't know", () => {
    const guess = turn({ action: "show_changes", patientId: "p1", reply: "He trusts less now." });
    const shown = sanitise(guess, { patients, room: null });
    expect(shown).toMatchObject({ action: "show_changes", patientId: "p1" });
    expect(shown.reply).not.toContain("trusts");
    const nobody = { ...guess, patientId: "nope" };
    expect(sanitise(nobody, { patients, room: null }).action).toBe("none");
    const room = {
      patientId: "p1",
      patientName: "Ruth Pennington",
      number: 1,
      transcript: "",
      earlier: "",
    };
    expect(sanitise(nobody, { patients, room })).toMatchObject({
      action: "show_changes",
      patientId: "p1",
    });
  });

  it("starts practice on the skill asked for", () => {
    expect(
      sanitise(turn({ action: "practise_skill", skill: "repair" }), { patients, room: null }),
    ).toMatchObject({ action: "practise_skill", skill: "repair" });
  });

  it("can't end a session that isn't running", () => {
    expect(sanitise(turn({ action: "end_session" }), { patients, room: null }).action).toBe("none");
  });
});

const answerOnly = (reply: string): CoachTurn => ({
  reply,
  action: "none",
  description: null,
  patientId: null,
  change: null,
  skill: null,
  sources: [],
});

describe("coachTurn", () => {
  it("keeps only sources it was given", async () => {
    const references = [
      {
        id: "tip-50#3",
        documentId: "tip-50",
        title: "TIP 50",
        kind: "guidance" as const,
        approach: null,
        citation: "",
        url: null,
        headingPath: "TIP 50 › p. 14",
        text: "Ask directly.",
        meta: {},
        score: 1,
      },
    ];
    const engine = createFakeEngine([
      { tool: turn({ reply: "Ask directly.", sources: ["tip-50#3", "invented#1"] }) },
    ]);
    const result = await coachTurn({
      message: "how do I ask about suicide?",
      history: [],
      patients,
      room: null,
      awaitingDescription: false,
      references,
      engine,
    });
    expect(result.turn.sources).toEqual(["tip-50#3"]);
    expect(JSON.stringify(engine.calls[0])).toContain("[tip-50#3]");
  });

  it("answers a question without creating anyone", async () => {
    const engine = createFakeEngine([
      { tool: turn({ reply: "You can describe a patient, or get a random one." }) },
    ]);
    const result = await coachTurn({
      message: "what can i do",
      history: [],
      patients,
      room: null,
      awaitingDescription: true,
      references: [],
      engine,
    });
    expect(result.turn.action).toBe("none");
    const system = JSON.stringify(engine.calls[0]?.systemPrompt ?? engine.calls[0]);
    expect(system).toContain("You just asked them to describe a patient");
    expect(system).toContain("id p1: Ruth Pennington");
  });

  it("starts the conversation with the therapist", async () => {
    const engine = createFakeEngine([{ tool: turn({ reply: "Hello." }) }]);
    await coachTurn({
      message: "hi",
      history: [{ role: "coach", text: "(Showed their patients.)" }],
      patients,
      room: null,
      awaitingDescription: false,
      references: [],
      engine,
    });
    expect(engine.calls[0]?.messages[0]?.role).toBe("user");
  });

  it("opens past sessions only for a known patient", () => {
    expect(
      sanitise(turn({ action: "show_history", patientId: "p1" }), { patients, room: null }).action,
    ).toBe("show_history");
    expect(
      sanitise(turn({ action: "show_history", patientId: "nope" }), { patients, room: null })
        .action,
    ).toBe("none");
  });

  it("sits beside a practice scene without naming a skill that's still a secret", async () => {
    const engine = createFakeEngine([
      { tool: { ...answerOnly("Look at her last line."), action: "create_random" } },
    ]);
    const scene = {
      skill: null,
      name: "Leanne",
      who: "37, receptionist",
      before: "Third session.",
      transcript: "Leanne: He just worries.",
      wentOn: "",
      otherTries: "",
      ownPatient: false,
    };
    const { turn: said } = await coachTurn({
      message: "what am I missing?",
      history: [],
      patients,
      room: null,
      scene,
      awaitingDescription: false,
      references: [],
      engine,
    });
    expect(said.action).toBe("none");
    const seen = JSON.stringify(engine.calls[0]);
    expect(seen).toContain("He just worries.");
    expect(seen).toContain("not to be told which skill");
  });

  it("knows which moment a reply said again belongs to, and what the evaluation said", async () => {
    const engine = createFakeEngine([{ tool: answerOnly("Partly.") }]);
    const about = {
      text: "You're falling apart?",
      tried: true,
      after: null,
      note: "Not her phrase.",
    };
    await coachTurn({
      message: "Do you agree?",
      history: [],
      patients,
      room: null,
      about,
      awaitingDescription: false,
      references: [],
      engine,
    });
    const seen = JSON.stringify(engine.calls[0]);
    expect(seen).toContain("their opening line");
    expect(seen).toContain("Not her phrase.");
    expect(seen).toContain("the patient never heard it");
  });
});
