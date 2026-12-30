/** Starting a session with a patient, and reading one back. */
import { randomUUID } from "node:crypto";

import { and, asc, count, desc, eq, lt } from "drizzle-orm";

import { weekBetween } from "../agents/week.js";
import { getDb, schema } from "../db/index.js";
import { laterBy } from "../domain/calendar.js";
import { formatClock } from "../domain/clock.js";
import { jobInSentence } from "../domain/job-title.js";
import { didntComeNote } from "../domain/leaving.js";
import { kindOfWeek } from "../domain/week.js";
import { coachNotesAt } from "./coach-notes.js";
import { movedOn, type Options, PatientError } from "./errors.js";
import {
  firstOf,
  livedUpTo,
  loadEarlier,
  loadPatient,
  loadRoom,
  openSessionFor,
  type PatientRow,
  saveStep,
  weeksAfter,
} from "./store.js";
import type { ReplyFeedback, SessionView } from "./views.js";

const { patients, patientSessions, turns, replyEvaluations } = schema;

/** The note a session opens with. Anything more is for the therapist to notice once they talk. */
export const arrivalLine = (sessionNumber: number, weeks = 1): string =>
  sessionNumber === 1
    ? "First session. You start."
    : `Session ${sessionNumber}, ${laterBy(weeks)}. You start.`;

export interface StartedSession extends SessionView {
  arrival: string;
  resumed: boolean;
}

export async function startSession(
  ownerEmail: string,
  patientId: string,
  options: Options = {},
): Promise<StartedSession> {
  const patient = await loadPatient(ownerEmail, patientId);
  const open = await openSessionFor(ownerEmail, patientId);
  if (open) return resumed(ownerEmail, open.id);

  const [last] = await getDb()
    .select({ id: patientSessions.id, comesBack: patientSessions.comesBack })
    .from(patientSessions)
    .where(
      and(eq(patientSessions.patientId, patientId), eq(patientSessions.ownerEmail, ownerEmail)),
    )
    .orderBy(desc(patientSessions.number))
    .limit(1);
  if (last?.comesBack === false) return didntCome(ownerEmail, last.id);

  const [{ total } = { total: 0 }] = await getDb()
    .select({ total: count() })
    .from(patientSessions)
    .where(
      and(eq(patientSessions.patientId, patientId), eq(patientSessions.ownerEmail, ownerEmail)),
    );
  const id = randomUUID();
  const number = total + 1;
  const weeks = (await weeksAfter(ownerEmail, patientId)).at(-1);
  const arrival = arrivalLine(number, weeks);
  const week = await weekBefore(patient, number, weeks, options);
  const started = await getDb().transaction(async (tx) => {
    // They may have been deleted while their week was being written.
    const [now] = await tx
      .select({ state: patients.state })
      .from(patients)
      .where(and(eq(patients.id, patientId), eq(patients.ownerEmail, ownerEmail)))
      .for("update");
    if (!now) throw new PatientError("not-found", "No patient with that id.", 404);
    // Two clicks at once both get here; the second finds the number taken and joins the first.
    const made = await tx
      .insert(patientSessions)
      .values({ id, patientId, ownerEmail, number, week })
      .onConflictDoNothing()
      .returning({ id: patientSessions.id });
    if (!made.length) return false;
    await tx.insert(turns).values({
      id: randomUUID(),
      sessionId: id,
      patientId,
      ownerEmail,
      idx: 0,
      speaker: "note",
      text: arrival,
      // As they come in: they may have been changed since they were last seen.
      meta: {
        trust: now.state.trust,
        distress: now.state.distress,
        ideation: now.state.ideation,
        disclosed: null,
      },
    });
    await tx
      .update(patients)
      .set({ updatedAt: new Date() })
      .where(and(eq(patients.id, patientId), eq(patients.ownerEmail, ownerEmail)));
    return true;
  });
  if (started) return { ...(await getSession(ownerEmail, id)), arrival, resumed: false };
  const first = await openSessionFor(ownerEmail, patientId);
  if (!first) throw movedOn();
  return resumed(ownerEmail, first.id);
}

/** Life went on since the last session. Before the first there is only their profile. */
async function weekBefore(
  { id, ownerEmail, profile }: PatientRow,
  number: number,
  weeks = 1,
  options: Options,
): Promise<string | null> {
  if (number === 1) return null;
  const [earlier, lived] = await Promise.all([
    loadEarlier(ownerEmail, id, number),
    livedUpTo(ownerEmail, id),
  ]);
  return weekBetween({ profile, earlier, lived, weeks, kind: kindOfWeek(), ...options });
}

/** The next session, and nobody comes. It is said at the end of their last one, which is where it can still be taken back. */
async function didntCome(ownerEmail: string, sessionId: string): Promise<StartedSession> {
  const room = await loadRoom(ownerEmail, sessionId);
  const { session, patient } = room;
  if (!session.stoppedAt) {
    const text = didntComeNote(firstOf(patient.name), session.weeksUntilNext ?? 1);
    await saveStep(room, {
      lines: [{ speaker: "note", text }],
      session: { stoppedAt: new Date() },
    });
  }
  const view = await getSession(ownerEmail, sessionId);
  return { ...view, arrival: view.turns.at(-1)?.text ?? "", resumed: true };
}

async function resumed(ownerEmail: string, sessionId: string): Promise<StartedSession> {
  const view = await getSession(ownerEmail, sessionId);
  return { ...view, arrival: view.turns[0]?.text ?? arrivalLine(view.number), resumed: true };
}

export async function getSession(ownerEmail: string, sessionId: string): Promise<SessionView> {
  const { session, patient, history } = await loadRoom(ownerEmail, sessionId);
  const [evaluations, coachNotes, [previous]] = await Promise.all([
    evaluationsIn(ownerEmail, sessionId),
    coachNotesAt(ownerEmail, { sessionId }),
    getDb()
      .select({ id: patientSessions.id })
      .from(patientSessions)
      .where(
        and(
          eq(patientSessions.patientId, session.patientId),
          eq(patientSessions.ownerEmail, ownerEmail),
          lt(patientSessions.number, session.number),
        ),
      )
      .orderBy(desc(patientSessions.number))
      .limit(1),
  ]);
  const { age, occupation, cameAbout, email } = patient.profile.intake;
  return {
    id: session.id,
    patientId: session.patientId,
    patientName: patient.name,
    about: `${age}, ${jobInSentence(occupation)}`,
    cameAbout,
    email,
    number: session.number,
    status: session.status,
    walkedOut: session.endedBy === "patient",
    stopped: session.stoppedAt !== null,
    phase: session.phase,
    minutes: session.minutes,
    clock: formatClock(session.minutes),
    turns: history.map(({ id, idx, speaker, kind, text, nonverbal }) => ({
      idx,
      speaker,
      text,
      nonverbal,
      ...(kind === "changed" ? { changeId: id } : {}),
    })),
    evaluations,
    coachNotes,
    previousSessionId: previous?.id ?? null,
  };
}

async function evaluationsIn(ownerEmail: string, sessionId: string): Promise<ReplyFeedback[]> {
  return getDb()
    .select({
      turnIdx: replyEvaluations.turnIdx,
      ownView: replyEvaluations.ownView,
      aim: replyEvaluations.aim,
      evaluation: replyEvaluations.evaluation,
      attempts: replyEvaluations.attempts,
      disagreed: replyEvaluations.disagreed,
    })
    .from(replyEvaluations)
    .where(
      and(eq(replyEvaluations.sessionId, sessionId), eq(replyEvaluations.ownerEmail, ownerEmail)),
    )
    .orderBy(asc(replyEvaluations.turnIdx));
}
