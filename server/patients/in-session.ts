/**
 * Being in a session: saying something, ending it, opening it again, taking a reply back, saying
 * something else instead, and throwing the session away. Whatever the model has
 * to say comes first and is saved in one go, so a call that fails, or a session
 * that moved on meanwhile, leaves everything as it was.
 */
import { isDeepStrictEqual } from "node:util";

import { and, desc, eq } from "drizzle-orm";

import { outOfRoleMessage, steppedOutOfRole } from "../agents/safety.js";
import { getDb, schema } from "../db/index.js";
import { stateAfterChange } from "../domain/change.js";
import { formatClock } from "../domain/clock.js";
import { endingBegins } from "../domain/ending.js";
import type { PatientProfile } from "../domain/profile.js";
import { rewindClock, rewindState } from "../domain/rewind.js";
import { initialState, type PatientState } from "../domain/state-rules.js";
import { type Options, PatientError } from "./errors.js";
import { feedbackOn, therapistReply } from "./replies.js";
import { getSession } from "./sessions.js";
import { answerTo, carryingOn, endingOf, requireOpen, resultOf } from "./steps.js";
import {
  asTheyCameIn,
  claim,
  eraseFrom,
  firstOf,
  loadRoom,
  nextIdx,
  restorePatient,
  type Room,
  saveStep,
  type SessionChange,
  type TurnRow,
  type Tx,
  writeStep,
} from "./store.js";
import type { SessionView, StepResult } from "./views.js";

const { patientSessions, replyEvaluations } = schema;

export async function sendToPatient(
  ownerEmail: string,
  sessionId: string,
  text: string,
  options: Options = {},
): Promise<StepResult> {
  const room = await loadRoom(ownerEmail, sessionId);
  requireOpen(room);
  if (await steppedOutOfRole(text, options)) return aside(room);
  const step = await answerTo(room, text, options);
  await saveStep(room, step);
  return resultOf(room, step);
}

export async function endSession(
  ownerEmail: string,
  sessionId: string,
  {
    words = null,
    ...options
  }: Options & { /** Said to them before they go. */ words?: string | null } = {},
): Promise<StepResult> {
  const room = await loadRoom(ownerEmail, sessionId);
  requireOpen(room);
  if (words && (await steppedOutOfRole(words, options))) return aside(room);
  const step = await endingOf(room, words, options);
  await saveStep(room, step);
  return resultOf(room, step);
}

/** Carries on past the hour. */
export async function keepTalking(ownerEmail: string, sessionId: string): Promise<SessionView> {
  const room = await loadRoom(ownerEmail, sessionId);
  requireOpen(room);
  await saveStep(room, carryingOn(room));
  return getSession(ownerEmail, sessionId);
}

/** The therapist speaking as themselves about their own safety: it never reaches the patient. */
function aside({ session, patient }: Room): StepResult {
  return {
    therapistIdx: null,
    events: [{ kind: "coach", text: outOfRoleMessage(firstOf(patient.name)) }],
    phase: session.status === "ended" ? "ended" : session.phase,
    walkedOut: false,
    minutes: session.minutes,
    clock: formatClock(session.minutes),
  };
}

/**
 * Takes back a reply and everything after it. A session that has ended opens
 * again, as long as it's the patient's latest.
 */
export async function takeBack(
  ownerEmail: string,
  sessionId: string,
  turnIdx: number,
): Promise<{ text: string; session: SessionView }> {
  const room = await loadRoom(ownerEmail, sessionId);
  const { text } = therapistReply(room.history, turnIdx);
  await requireLatest(room);
  const before = await roomBefore(room, turnIdx);
  await asLatest(room, async (tx) => {
    await claim(tx, room.session, before.change);
    await eraseFrom(tx, room.session, turnIdx, before.changes);
    await restorePatient(tx, room.patient, before.room.patient);
  });
  return { text, session: await getSession(ownerEmail, sessionId) };
}

/** Undoes only the end of the patient's latest session, to carry on from there. */
export async function reopenSession(
  ownerEmail: string,
  sessionId: string,
): Promise<{ text: string | null; session: SessionView }> {
  const room = await loadRoom(ownerEmail, sessionId);
  const { session, patient, history } = room;
  if (session.status !== "ended")
    throw new PatientError("session-open", "That session is still open.", 409);
  await requireLatest(room);
  const first = firstOf(patient.name);
  if (session.endedBy === "patient")
    throw new PatientError(
      "session-ended",
      `${first} walked out, so there is no ending to undo. Take back the reply that made them leave.`,
      409,
    );
  const from = history[endingBegins(history)];
  if (!from) throw new PatientError("session-ended", "There is nothing here to go back to.", 409);
  const before = await roomBefore(room, from.idx);
  await asLatest(room, async (tx) => {
    await claim(tx, session, before.change);
    await eraseFrom(tx, session, from.idx, before.changes);
    await restorePatient(tx, patient, before.room.patient);
  });
  return {
    text: from.speaker === "therapist" ? from.text : null,
    session: await getSession(ownerEmail, sessionId),
  };
}

/**
 * Other words at the same moment: the old reply and everything after it go, and
 * the session carries on from the new ones. If they were evaluated when they
 * were tried out, that stays with them: it's the same words at the same moment.
 */
export async function sayInstead(
  ownerEmail: string,
  sessionId: string,
  turnIdx: number,
  text: string,
  options: Options = {},
): Promise<StepResult & { session: SessionView }> {
  const room = await loadRoom(ownerEmail, sessionId);
  therapistReply(room.history, turnIdx);
  await requireLatest(room);
  // Said as themselves, not to the patient: then there is nothing to replace the old reply with, and it stays.
  if (await steppedOutOfRole(text, options))
    return { ...aside(room), session: await getSession(ownerEmail, sessionId) };

  const tried = (await feedbackOn(ownerEmail, sessionId, turnIdx))?.attempts.findLast(
    (attempt) => attempt.text === text,
  );
  const before = await roomBefore(room, turnIdx);
  const step = await answerTo(before.room, text, options);
  const result = resultOf(before.room, step);
  await asLatest(room, async (tx) => {
    await claim(tx, room.session, { ...before.change, ...step.session });
    await eraseFrom(tx, room.session, turnIdx, before.changes);
    await restorePatient(tx, room.patient, before.room.patient);
    await writeStep(tx, before.room, step);
    if (tried && result.therapistIdx !== null) {
      await tx.insert(replyEvaluations).values({
        sessionId,
        turnIdx: result.therapistIdx,
        ownerEmail,
        ownView: null,
        evaluation: tried.evaluation,
      });
    }
  });
  return { ...result, session: await getSession(ownerEmail, sessionId) };
}

/** Throws away the patient's latest session, as if it never happened. */
export async function deleteSession(
  ownerEmail: string,
  sessionId: string,
): Promise<{ id: string; patientName: string }> {
  const room = await loadRoom(ownerEmail, sessionId);
  await requireLatest(room);
  const patient = await patientBefore(room);
  await asLatest(room, async (tx) => {
    await claim(tx, room.session, {});
    await tx
      .delete(patientSessions)
      .where(and(eq(patientSessions.id, sessionId), eq(patientSessions.ownerEmail, ownerEmail)));
    await restorePatient(tx, room.patient, patient);
  });
  return { id: sessionId, patientName: room.patient.name };
}

async function requireLatest(
  { session }: Room,
  db: Tx | ReturnType<typeof getDb> = getDb(),
): Promise<void> {
  const [latest] = await db
    .select({ id: patientSessions.id })
    .from(patientSessions)
    .where(
      and(
        eq(patientSessions.patientId, session.patientId),
        eq(patientSessions.ownerEmail, session.ownerEmail),
      ),
    )
    .orderBy(desc(patientSessions.number))
    .limit(1);
  if (latest?.id !== session.id) throw anotherSince();
}

const anotherSince = () =>
  new PatientError(
    "session-ended",
    "You've had another session with them since, so this one can't be changed. Delete the later ones first, latest first.",
    409,
  );

/**
 * Changes a session as one step, if it is still the patient's latest. Checked
 * again here, as a newer one may have started while the model was answering;
 * if one starts at this very moment, the database's one-open-session rule
 * stops one of the two, and that is said the same way.
 */
async function asLatest(room: Room, change: (tx: Tx) => Promise<void>): Promise<void> {
  try {
    await getDb().transaction(async (tx) => {
      await requireLatest(room, tx);
      await change(tx);
    });
  } catch (error) {
    const { code, constraint_name: rule } =
      (error as { cause?: { code?: unknown; constraint_name?: unknown } }).cause ?? {};
    if ((code === "23505" && rule === "patient_sessions_one_open_idx") || code === "40P01")
      throw anotherSince();
    throw error;
  }
}

/**
 * The room as it was just before a reply, and what has to change in the session
 * to get there. Only what was said goes: a change made to the patient since then
 * was made to them, not to the conversation, so it stays, and so does its line.
 */
async function roomBefore(
  room: Room,
  turnIdx: number,
): Promise<{ room: Room; change: SessionChange; changes: TurnRow[] }> {
  const { session, patient, history } = room;
  const kept = history.filter((turn) => turn.idx < turnIdx);
  const removed = history.filter((turn) => turn.idx >= turnIdx);
  const change = {
    ...rewindClock(kept),
    status: "open" as const,
    endedAt: null,
    endedBy: null,
    weeksUntilNext: null,
    comesBack: null,
    stoppedAt: null,
  };
  let state = await stateBefore(room, kept, removed, patient.profile);
  const changes: TurnRow[] = [];
  for (const turn of removed) {
    if (!turn.meta?.change) continue;
    state = stateAfterChange(state, turn.meta.change.before, turn.meta.change.after);
    const { trust, distress, ideation } = state;
    changes.push({
      ...turn,
      idx: nextIdx(kept) + changes.length,
      meta: { ...turn.meta, trust, distress, ideation },
    });
  }
  return {
    room: {
      session: { ...session, ...change },
      patient: { ...patient, state },
      history: [...kept, ...changes],
    },
    change,
    changes,
  };
}

/** The patient as they were before the session, and before any change made to them in it. */
async function patientBefore(room: Room): Promise<Room["patient"]> {
  const { patient, history: removed } = room;
  const changes = removed.flatMap((turn) => (turn.meta?.change ? [turn.meta.change] : []));
  // Changed again since, outside this session: then that is who they are now.
  const undone = changes.length > 0 && isDeepStrictEqual(changes.at(-1)?.after, patient.profile);
  const profile = (undone && changes[0]?.before) || patient.profile;
  return { ...patient, profile, state: await stateBefore(room, [], removed, profile) };
}

/** How they were when only `kept` had been said. */
async function stateBefore(
  { session, patient }: Room,
  kept: TurnRow[],
  removed: TurnRow[],
  profile: PatientProfile,
): Promise<PatientState> {
  return rewindState({
    current: patient.state,
    removed: removed.flatMap((turn) => (turn.meta ? [turn.meta] : [])),
    last:
      kept.findLast((turn) => turn.meta)?.meta ??
      (await asTheyCameIn(session.ownerEmail, patient.id, session.number)),
    initial: initialState(profile),
  });
}
