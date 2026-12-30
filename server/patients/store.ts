/**
 * Reading a therapist's patients, sessions and lines, and the one way a session
 * is written to. Every query is scoped to the signed-in therapist's email.
 *
 * What comes back here includes what the patient is hiding. It stays on the
 * server: only what `views.ts` describes is ever sent out.
 */
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import { and, asc, desc, eq, gte, isNotNull, lt, lte, notInArray, sql } from "drizzle-orm";

import { getDb, schema } from "../db/index.js";
import type { TurnMeta } from "../db/schema.js";
import type { EarlierSession, LivedWeek } from "../domain/earlier.js";
import type { LineKind } from "../domain/line-kinds.js";
import { type PatientState, START } from "../domain/state-rules.js";
import { movedOn, PatientError } from "./errors.js";

const { patients, patientSessions, turns, sessionReviews, replyEvaluations } = schema;

export type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
export type PatientRow = typeof patients.$inferSelect;
export type SessionRow = typeof patientSessions.$inferSelect;
export type TurnRow = typeof turns.$inferSelect;
export type SessionChange = Partial<
  Pick<
    SessionRow,
    | "status"
    | "phase"
    | "minutes"
    | "endedBy"
    | "endedAt"
    | "weeksUntilNext"
    | "comesBack"
    | "stoppedAt"
  >
>;

/** More than anyone has, and few enough to send in one go. */
export const LONGEST_LIST = 500;

export const firstOf = (name: string): string => name.split(" ")[0] ?? name;

// ---------- Reading ----------

export async function loadPatient(ownerEmail: string, id: string): Promise<PatientRow> {
  const [row] = await getDb()
    .select()
    .from(patients)
    .where(and(eq(patients.id, id), eq(patients.ownerEmail, ownerEmail)))
    .limit(1);
  if (!row) throw new PatientError("not-found", "No patient with that id.", 404);
  return row;
}

export async function loadSession(ownerEmail: string, sessionId: string): Promise<SessionRow> {
  const [row] = await getDb()
    .select()
    .from(patientSessions)
    .where(and(eq(patientSessions.id, sessionId), eq(patientSessions.ownerEmail, ownerEmail)))
    .limit(1);
  if (!row) throw new PatientError("not-found", "No session with that id.", 404);
  return row;
}

export async function openSessionFor(
  ownerEmail: string,
  patientId: string,
): Promise<SessionRow | null> {
  const [row] = await getDb()
    .select()
    .from(patientSessions)
    .where(
      and(
        eq(patientSessions.patientId, patientId),
        eq(patientSessions.ownerEmail, ownerEmail),
        eq(patientSessions.status, "open"),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function loadTurns(ownerEmail: string, sessionId: string): Promise<TurnRow[]> {
  return getDb()
    .select()
    .from(turns)
    .where(and(eq(turns.sessionId, sessionId), eq(turns.ownerEmail, ownerEmail)))
    .orderBy(asc(turns.idx));
}

/** Everything a step in a session starts from. */
export interface Room {
  session: SessionRow;
  patient: PatientRow;
  history: TurnRow[];
}

export async function loadRoom(ownerEmail: string, sessionId: string): Promise<Room> {
  // The session first: whatever happens after it is read makes its version old, and then nothing is saved over it.
  const session = await loadSession(ownerEmail, sessionId);
  const [patient, history] = await Promise.all([
    loadPatient(ownerEmail, session.patientId),
    loadTurns(ownerEmail, sessionId),
  ]);
  return { session, patient, history };
}

/** Every session before this one, as it was said. */
export async function loadEarlier(
  ownerEmail: string,
  patientId: string,
  beforeNumber: number,
): Promise<EarlierSession[]> {
  if (beforeNumber <= 1) return [];
  const rows = await getDb()
    .select({
      number: patientSessions.number,
      speaker: turns.speaker,
      kind: turns.kind,
      text: turns.text,
      nonverbal: turns.nonverbal,
    })
    .from(turns)
    .innerJoin(patientSessions, eq(turns.sessionId, patientSessions.id))
    .where(
      and(
        eq(turns.patientId, patientId),
        eq(turns.ownerEmail, ownerEmail),
        lt(patientSessions.number, beforeNumber),
      ),
    )
    .orderBy(asc(patientSessions.number), asc(turns.idx));
  const sessions = new Map<number, EarlierSession>();
  for (const { number, kind, ...turn } of rows) {
    // They never know they were changed.
    if (kind === "changed") continue;
    const session = sessions.get(number) ?? { number, turns: [] };
    session.turns.push(turn);
    sessions.set(number, session);
  }
  return [...sessions.values()];
}

/** What happened to them before each session, up to this one, oldest first. */
export async function livedUpTo(
  ownerEmail: string,
  patientId: string,
  number = LONGEST_LIST,
): Promise<LivedWeek[]> {
  const rows = await getDb()
    .select({ number: patientSessions.number, happened: patientSessions.week })
    .from(patientSessions)
    .where(
      and(
        eq(patientSessions.patientId, patientId),
        eq(patientSessions.ownerEmail, ownerEmail),
        lte(patientSessions.number, number),
      ),
    )
    .orderBy(asc(patientSessions.number));
  return rows.flatMap(({ number: at, happened }) => (happened ? [{ number: at, happened }] : []));
}

/** The weeks between each session and the next, oldest first: one, unless they agreed otherwise. */
export async function weeksAfter(ownerEmail: string, patientId: string): Promise<number[]> {
  const rows = await getDb()
    .select({ weeks: patientSessions.weeksUntilNext })
    .from(patientSessions)
    .where(
      and(eq(patientSessions.patientId, patientId), eq(patientSessions.ownerEmail, ownerEmail)),
    )
    .orderBy(asc(patientSessions.number));
  return rows.map((row) => row.weeks ?? 1);
}

/** How the patient was when they came in. Sessions from before that was kept go by where the last one left them; null before the first. */
export async function asTheyCameIn(
  ownerEmail: string,
  patientId: string,
  number: number,
): Promise<TurnMeta | null> {
  const [arrival] = await getDb()
    .select({ meta: turns.meta })
    .from(turns)
    .innerJoin(patientSessions, eq(turns.sessionId, patientSessions.id))
    .where(
      and(
        eq(turns.patientId, patientId),
        eq(turns.ownerEmail, ownerEmail),
        eq(patientSessions.number, number),
        eq(turns.idx, 0),
      ),
    )
    .limit(1);
  return arrival?.meta ?? lastMomentBefore(ownerEmail, patientId, number);
}

async function lastMomentBefore(
  ownerEmail: string,
  patientId: string,
  number: number,
): Promise<TurnMeta | null> {
  if (number <= 1) return null;
  const [row] = await getDb()
    .select({ meta: turns.meta })
    .from(turns)
    .innerJoin(patientSessions, eq(turns.sessionId, patientSessions.id))
    .where(
      and(
        eq(turns.patientId, patientId),
        eq(turns.ownerEmail, ownerEmail),
        lt(patientSessions.number, number),
        isNotNull(turns.meta),
      ),
    )
    .orderBy(desc(patientSessions.number), desc(turns.idx))
    .limit(1);
  return row?.meta ?? null;
}

/** Trust at the start of a session. */
export async function trustAtStart(
  ownerEmail: string,
  patientId: string,
  number: number,
): Promise<number> {
  return (await asTheyCameIn(ownerEmail, patientId, number))?.trust ?? START.trust;
}

// ---------- Writing ----------

export interface NewLine {
  speaker: TurnRow["speaker"];
  text: string;
  kind?: LineKind;
  nonverbal?: string | null;
  meta?: TurnMeta;
}

/** What one step in a session led to, worked out before anything is written, so a step that fails changes nothing. */
export interface Step {
  lines: NewLine[];
  /** Where the session is after it. */
  session: SessionChange;
  /** How the patient is after it, if that changed. */
  state?: PatientState;
}

export async function saveStep(room: Room, step: Step): Promise<void> {
  await getDb().transaction(async (tx) => {
    await claim(tx, room.session, step.session);
    await writeStep(tx, room, step);
  });
}

/** Moves the session on, only if nothing has happened in it since it was read. */
export async function claim(tx: Tx, session: SessionRow, change: SessionChange): Promise<void> {
  const updated = await tx
    .update(patientSessions)
    .set({ ...change, version: sql`${patientSessions.version} + 1` })
    .where(
      and(
        eq(patientSessions.id, session.id),
        eq(patientSessions.ownerEmail, session.ownerEmail),
        eq(patientSessions.version, session.version),
      ),
    )
    .returning({ id: patientSessions.id });
  if (!updated.length) throw movedOn();
}

/** The lines and what they did to the patient. The caller has claimed the session. */
export async function writeStep(
  tx: Tx,
  { session, patient, history }: Room,
  step: Step,
): Promise<void> {
  const base = { sessionId: session.id, patientId: patient.id, ownerEmail: session.ownerEmail };
  const next = nextIdx(history);
  if (step.lines.length)
    await tx
      .insert(turns)
      .values(step.lines.map((line, n) => ({ ...base, ...line, id: randomUUID(), idx: next + n })));
  await tx
    .update(patients)
    .set({ ...(step.state ? { state: step.state } : {}), updatedAt: new Date() })
    .where(and(eq(patients.id, patient.id), eq(patients.ownerEmail, session.ownerEmail)));
}

export const nextIdx = (history: Pick<TurnRow, "idx">[]): number => (history.at(-1)?.idx ?? -1) + 1;

/** Takes the lines from `turnIdx` on out of the session, with everything written about them. The lines in `stay` move up instead. The caller has claimed the session. */
export async function eraseFrom(
  tx: Tx,
  session: SessionRow,
  turnIdx: number,
  stay: TurnRow[],
): Promise<void> {
  const { id, ownerEmail } = session;
  await tx.delete(turns).where(
    and(
      eq(turns.sessionId, id),
      eq(turns.ownerEmail, ownerEmail),
      gte(turns.idx, turnIdx),
      notInArray(
        turns.id,
        stay.map((turn) => turn.id),
      ),
    ),
  );
  // In order, so each place is free by the time a line moves into it.
  for (const { id: turnId, idx, meta } of stay)
    await tx
      .update(turns)
      .set({ idx, meta })
      .where(and(eq(turns.id, turnId), eq(turns.ownerEmail, ownerEmail)));
  await tx
    .delete(replyEvaluations)
    .where(
      and(
        eq(replyEvaluations.sessionId, id),
        eq(replyEvaluations.ownerEmail, ownerEmail),
        gte(replyEvaluations.turnIdx, turnIdx),
      ),
    );
  await tx
    .delete(sessionReviews)
    .where(and(eq(sessionReviews.sessionId, id), eq(sessionReviews.ownerEmail, ownerEmail)));
}

/** The patient as they were before what was taken back, unless someone has changed them since `read`. */
export async function restorePatient(
  tx: Tx,
  read: PatientRow,
  { id, ownerEmail, profile, state }: PatientRow,
): Promise<void> {
  const [now] = await tx
    .select({ profile: patients.profile })
    .from(patients)
    .where(and(eq(patients.id, id), eq(patients.ownerEmail, ownerEmail)))
    .for("update");
  if (!isDeepStrictEqual(now?.profile, read.profile))
    throw new PatientError(
      "session-ended",
      `${firstOf(read.name)} was changed somewhere else in the meantime. Try again.`,
      409,
    );
  await tx
    .update(patients)
    .set({ profile, name: profile.intake.name, state, updatedAt: new Date() })
    .where(and(eq(patients.id, id), eq(patients.ownerEmail, ownerEmail)));
}
