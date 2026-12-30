import { describe, expect, it, vi } from "vitest";

import { goes, patientOf, returns, says, someone } from "../../test/people.js";
import { createFakeEngine } from "../llm/fake-engine.js";
import { coachContext } from "./coach-context.js";
import { deleteSession, endSession, sendToPatient } from "./in-session.js";
import { deletePatient, getPatientProfile } from "./patients.js";
import { getSession, startSession } from "./sessions.js";

const WEEK = "Rang Helen back on Sunday.";
const lived = (happened: string) => ({ tool: { happened } });

/** One session behind them, with something to do before the next. */
async function met() {
  const owner = someone();
  const patientId = await patientOf(owner);
  const { id } = await startSession(owner, patientId);
  await sendToPatient(owner, id, "Could you ring Helen this week?", {
    engine: createFakeEngine(says("I might.")),
  });
  await endSession(owner, id, { engine: createFakeEngine([goes(), returns(true)]) });
  return { owner, patientId };
}

describe("between two sessions", () => {
  it("something happened, which the patient knows and nobody else is told", async () => {
    const { owner, patientId } = await met();
    const engine = createFakeEngine([lived(WEEK)]);
    const next = await startSession(owner, patientId, { engine });
    expect(JSON.stringify(engine.calls[0]?.messages)).toContain("Could you ring Helen this week?");

    const reply = createFakeEngine(says("Fine, thank you."));
    await sendToPatient(owner, next.id, "How was your week?", { engine: reply });
    expect(JSON.stringify(reply.calls[0])).toContain(`Since the last session: ${WEEK}`);
    // Not whoever notes how it went.
    expect(JSON.stringify(reply.calls[1])).not.toContain(WEEK);

    for (const out of [
      next,
      await getSession(owner, next.id),
      await coachContext(owner, next.id),
      await coachContext(owner, null),
    ])
      expect(JSON.stringify(out)).not.toContain(WEEK);
    expect((await getPatientProfile(owner, patientId)).lived).toEqual([
      { number: 2, happened: WEEK },
    ]);
  });

  it("goes on from the weeks before, and goes with its session", async () => {
    const { owner, patientId } = await met();
    const second = await startSession(owner, patientId, {
      engine: createFakeEngine([lived(WEEK)]),
    });
    await endSession(owner, second.id, { engine: createFakeEngine([goes(), returns(true)]) });
    const engine = createFakeEngine([lived("Helen came for lunch.")]);
    const third = await startSession(owner, patientId, { engine });
    expect(JSON.stringify(engine.calls[0]?.messages)).toContain(`Before session 2: ${WEEK}`);
    await deleteSession(owner, third.id);
    expect((await getPatientProfile(owner, patientId)).lived).toHaveLength(1);
  });

  it("is not made up before the first session, and never keeps the next from starting", async () => {
    const owner = someone();
    const engine = createFakeEngine([]);
    await startSession(owner, await patientOf(owner), { engine });
    expect(engine.calls).toHaveLength(0);

    const quiet = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { patientId, owner: other } = await met();
    const next = await startSession(other, patientId, { engine: createFakeEngine([]) });
    expect(next).toMatchObject({
      number: 2,
      status: "open",
      arrival: "Session 2, a week later. You start.",
    });
    expect((await getPatientProfile(other, patientId)).lived).toEqual([]);
    quiet.mockRestore();
  });

  it("says so when they are deleted while it is being written", async () => {
    const { owner, patientId } = await met();
    const engine = createFakeEngine([lived(WEEK)]);
    const starting = startSession(owner, patientId, {
      engine: {
        ...engine,
        async *stream(options) {
          await deletePatient(owner, patientId);
          yield* engine.stream(options);
        },
      },
    });
    await expect(starting).rejects.toMatchObject({ code: "not-found" });
  });
});
