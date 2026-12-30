/** Making, changing, listing and deleting patients. */
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import { and, asc, count, desc, eq, or, sql } from "drizzle-orm";

import { stillHere } from "../account/gone.js";
import {
  changeProfile,
  createAtRandom,
  createFromDescription,
  IDEATION_CAP,
} from "../agents/creator.js";
import { readFacts } from "../agents/profile-facts.js";
import { getDb, schema } from "../db/index.js";
import { changedInRoom, changeNote, editNote, stateAfterChange } from "../domain/change.js";
import { sampleDemographics } from "../domain/demographics.js";
import { sessionLines } from "../domain/earlier.js";
import { jobInSentence, jobOnly } from "../domain/job-title.js";
import {
  editedParts,
  type ProfileEdits,
  profileParts,
  withEdits,
  type ProfileFacts,
  otherRisk,
} from "../domain/profile-parts.js";
import { type Intake, PatientProfile } from "../domain/profile.js";
import { initialState, type PatientState } from "../domain/state-rules.js";
import { whatChanged } from "../domain/what-changed.js";
import { type Options, PatientError } from "./errors.js";
import {
  firstOf,
  livedUpTo,
  loadPatient,
  loadTurns,
  LONGEST_LIST,
  openSessionFor,
  type PatientRow,
} from "./store.js";
import type { FullProfile, PatientChanges, PatientFile, PatientSummary } from "./views.js";

const { patients, patientChanges, patientSessions, turns } = schema;

export async function listPatients(ownerEmail: string): Promise<PatientSummary[]> {
  const [rows, sessions] = await Promise.all([
    getDb()
      .select({
        id: patients.id,
        name: patients.name,
        origin: patients.origin,
        intake: sql<Intake>`${patients.profile} -> 'intake'`,
        updatedAt: patients.updatedAt,
      })
      .from(patients)
      .where(eq(patients.ownerEmail, ownerEmail))
      .orderBy(desc(patients.updatedAt))
      .limit(LONGEST_LIST),
    getDb()
      .select({
        patientId: patientSessions.patientId,
        n: count(),
        open: sql<
          string | null
        >`max(${patientSessions.id}) filter (where ${patientSessions.status} = 'open')`,
        stopped: sql<boolean>`bool_or(${patientSessions.stoppedAt} is not null)`,
      })
      .from(patientSessions)
      .where(eq(patientSessions.ownerEmail, ownerEmail))
      .groupBy(patientSessions.patientId),
  ]);
  const theirs = new Map(sessions.map((row) => [row.patientId, row]));
  return rows.map(({ id, name, origin, intake, updatedAt }) => ({
    id,
    name,
    origin,
    oneLine: oneLine(intake),
    cameAbout: intake.cameAbout,
    sessions: theirs.get(id)?.n ?? 0,
    openSessionId: theirs.get(id)?.open ?? null,
    stopped: theirs.get(id)?.stopped ?? false,
    updatedAt: updatedAt.toISOString(),
  }));
}

const oneLine = ({ age, occupation }: Intake) => `${age}, ${jobOnly(occupation)}`;

export async function getPatientFile(ownerEmail: string, id: string): Promise<PatientFile> {
  const patient = await loadPatient(ownerEmail, id);
  const [sessions, cameOut] = await Promise.all([
    getDb()
      .select({
        id: patientSessions.id,
        number: patientSessions.number,
        status: patientSessions.status,
        minutes: patientSessions.minutes,
      })
      .from(patientSessions)
      .where(and(eq(patientSessions.patientId, id), eq(patientSessions.ownerEmail, ownerEmail)))
      .orderBy(asc(patientSessions.number)),
    cameOutInTheirWords(ownerEmail, id),
  ]);
  return {
    id: patient.id,
    origin: patient.origin,
    intake: patient.profile.intake,
    cameOut,
    sessions,
  };
}

/** All of who they are, for a therapist who chose to look. Nothing else sends this out: not the Coach, not feedback, not an assistant. */
export async function getPatientProfile(ownerEmail: string, id: string): Promise<FullProfile> {
  const [{ name, profile, state }, lived] = await Promise.all([
    loadPatient(ownerEmail, id),
    livedUpTo(ownerEmail, id),
  ]);
  const { intake, unsaid } = profile;
  return {
    name,
    about: `${intake.age}, ${jobInSentence(intake.occupation)}`,
    cameAbout: intake.cameAbout,
    toldYou: unsaid
      .filter((item) => state.disclosed.includes(item.id))
      .map(({ content }) => content),
    parts: profileParts(profile, state.disclosed),
    otherRisk: otherRisk(profile),
    lived,
  };
}

/** What a patient has said that they held back at first, as they said it. */
async function cameOutInTheirWords(ownerEmail: string, patientId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ text: turns.text })
    .from(turns)
    .where(
      and(
        eq(turns.patientId, patientId),
        eq(turns.ownerEmail, ownerEmail),
        eq(turns.speaker, "patient"),
        sql`${turns.meta}->>'disclosed' IS NOT NULL`,
      ),
    )
    .orderBy(asc(turns.createdAt), asc(turns.idx));
  return rows.map((row) => row.text);
}

export type CreateRequest = { description: string } | { random: true };

export async function createPatient(
  ownerEmail: string,
  request: CreateRequest,
  options: Options = {},
): Promise<PatientFile> {
  const described = "description" in request ? request.description : null;
  const taken = (await listPatients(ownerEmail)).map((patient) => patient.name);
  const { profile } =
    described === null
      ? await createAtRandom(sampleDemographics(), { ...options, taken })
      : await createFromDescription(described, { ...options, taken });

  const id = randomUUID();
  await getDb().transaction(async (tx) => {
    await stillHere(tx, ownerEmail);
    await tx.insert(patients).values({
      id,
      ownerEmail,
      name: profile.intake.name,
      origin: described === null ? "random" : "described",
      profile,
      state: initialState(profile),
    });
  });
  return getPatientFile(ownerEmail, id);
}

/** Rewrites who they are. In the middle of a session it leaves a line in the room, and taking back what came before that line undoes it. */
export async function changePatient(
  ownerEmail: string,
  id: string,
  change: string,
  options: Options = {},
): Promise<PatientFile & { changed: string[]; changeId: string | null }> {
  const patient = await loadPatient(ownerEmail, id);
  const session = await openSessionFor(ownerEmail, id);
  const first = firstOf(patient.name);
  const said = session
    ? sessionLines(
        (await loadTurns(ownerEmail, session.id)).filter((turn) => turn.speaker !== "note"),
        { therapist: "Therapist", patient: first },
      )
    : undefined;
  const result = await changeProfile(patient.profile, change, {
    ...options,
    ...(said === undefined ? {} : { said }),
  });

  const changeId = await keepChange(ownerEmail, patient, session, (now) => {
    if (!isDeepStrictEqual(now.profile, patient.profile))
      throw new PatientError(
        "session-ended",
        `${first} was changed somewhere else in the meantime. Try again.`,
        409,
      );
    const profile = session
      ? changedInRoom(patient.profile, result.profile, now.state.disclosed)
      : result.profile;
    return {
      profile,
      state: stateAfterChange(now.state, patient.profile, profile),
      note: changeNote(first, change, firstOf(profile.intake.name)),
      asked: change.trim(),
    };
  });
  return {
    ...(await getPatientFile(ownerEmail, id)),
    changed: session ? [] : result.changed,
    changeId,
  };
}

/** Rewrites parts of the profile, kept word for word. In a session it holds from their next reply. */
export async function editPatient(
  ownerEmail: string,
  id: string,
  edits: ProfileEdits,
  options: Options = {},
): Promise<FullProfile> {
  const patient = await loadPatient(ownerEmail, id);
  const facts = await factsIn(edits, patient.profile, options);
  const session = await openSessionFor(ownerEmail, id);
  await keepChange(ownerEmail, patient, session, ({ profile: before, state }) => {
    const profile = PatientProfile.parse(
      withEdits(before, edits, state.disclosed, IDEATION_CAP, facts),
    );
    const parts = editedParts(before, profile, state.disclosed);
    if (!parts.length) return null;
    return {
      profile,
      state: stateAfterChange(state, before, profile),
      note: editNote(firstOf(patient.name), parts),
      asked: null,
    };
  });
  return getPatientProfile(ownerEmail, id);
}

const CHANGES_SHOWN = 10;

/** What each change did, latest first, worked out from who they were before and after it. Or only one of them: by its own id, or by the line it left in the room. */
export async function getPatientChanges(
  ownerEmail: string,
  id: string,
  changeId?: string,
): Promise<PatientChanges> {
  await loadPatient(ownerEmail, id);
  const rows = await getDb()
    .select()
    .from(patientChanges)
    .where(
      and(
        eq(patientChanges.patientId, id),
        eq(patientChanges.ownerEmail, ownerEmail),
        changeId
          ? or(eq(patientChanges.id, changeId), eq(patientChanges.turnId, changeId))
          : undefined,
      ),
    )
    .orderBy(desc(patientChanges.createdAt))
    .limit(CHANGES_SHOWN);
  return {
    changes: rows.map(({ createdAt, asked, before, after }) => ({
      at: createdAt.toISOString(),
      asked,
      differences: whatChanged(before, after),
    })),
  };
}

/** The age, pronouns and job, when what was rewritten can change them. Saving never waits on an AI that is down or used up. */
async function factsIn(
  { demographics, work }: ProfileEdits,
  { intake, hidden }: PatientProfile,
  { engine }: Options,
): Promise<ProfileFacts | null> {
  if (demographics === undefined && work === undefined) return null;
  try {
    return await readFacts(
      { demographics: demographics ?? hidden.demographics, work: work ?? hidden.work },
      intake,
      engine,
    );
  } catch (error) {
    console.warn("[profile] facts not read:", error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Keeps who they are from now on, and in the middle of a session leaves a line
 * in the room. `to` is given them as they are now, not as they were when this
 * began: they may have answered in the meantime. Null when nothing is different.
 * Gives the id the change is kept under.
 */
async function keepChange(
  ownerEmail: string,
  { id, name }: PatientRow,
  session: { id: string } | null | undefined,
  to: (now: PatientRow) => {
    profile: PatientProfile;
    state: PatientState;
    note: string;
    /** The therapist's words; null when they wrote in the profile themselves. */
    asked: string | null;
  } | null,
): Promise<string | null> {
  return getDb().transaction(async (tx) => {
    // The session is locked before the patient, as everywhere else. If it ended meanwhile there is no room to leave a line in.
    const [room] = session
      ? await tx
          .update(patientSessions)
          .set({ version: sql`${patientSessions.version} + 1` })
          .where(
            and(
              eq(patientSessions.id, session.id),
              eq(patientSessions.ownerEmail, ownerEmail),
              eq(patientSessions.status, "open"),
            ),
          )
          .returning({ id: patientSessions.id })
      : [];
    const [now] = await tx
      .select()
      .from(patients)
      .where(and(eq(patients.id, id), eq(patients.ownerEmail, ownerEmail)))
      .for("update");
    if (!now) throw new PatientError("not-found", "No patient with that id.", 404);
    // A session that opened in the meantime would get no line in the room.
    // One still being opened at this very instant isn't seen yet; then the change came just before it.
    const [openNow] = await tx
      .select({ id: patientSessions.id })
      .from(patientSessions)
      .where(
        and(
          eq(patientSessions.patientId, id),
          eq(patientSessions.ownerEmail, ownerEmail),
          eq(patientSessions.status, "open"),
        ),
      )
      .limit(1);
    if (openNow && openNow.id !== session?.id)
      throw new PatientError(
        "session-ended",
        `${firstOf(name)} has just come in for a session. Try the change again.`,
        409,
      );

    const next = to(now);
    if (!next) return null;
    const { profile, state, note, asked } = next;
    await tx
      .update(patients)
      .set({ profile, name: profile.intake.name, state, updatedAt: new Date() })
      .where(and(eq(patients.id, id), eq(patients.ownerEmail, ownerEmail)));
    const kept = {
      id: randomUUID(),
      patientId: id,
      ownerEmail,
      asked,
      before: now.profile,
      after: profile,
    };
    if (!room) {
      await tx.insert(patientChanges).values(kept);
      return kept.id;
    }
    const [last] = await tx
      .select({ idx: turns.idx })
      .from(turns)
      .where(and(eq(turns.sessionId, room.id), eq(turns.ownerEmail, ownerEmail)))
      .orderBy(desc(turns.idx))
      .limit(1);
    const { trust, distress, ideation } = state;
    const turnId = randomUUID();
    await tx.insert(turns).values({
      id: turnId,
      sessionId: room.id,
      patientId: id,
      ownerEmail,
      idx: (last?.idx ?? -1) + 1,
      speaker: "note",
      kind: "changed",
      text: note,
      // It carries how they are from here, so the next reply is measured from this and not from before.
      meta: {
        trust,
        distress,
        ideation,
        disclosed: null,
        change: { before: now.profile, after: profile },
      },
    });
    // Taking the line back takes this with it: then the change never was.
    await tx.insert(patientChanges).values({ ...kept, turnId });
    return kept.id;
  });
}

export async function deletePatient(
  ownerEmail: string,
  id: string,
): Promise<{ id: string; name: string }> {
  const { name } = await loadPatient(ownerEmail, id);
  await getDb()
    .delete(patients)
    .where(and(eq(patients.id, id), eq(patients.ownerEmail, ownerEmail)));
  return { id, name };
}

/** All of them, with their sessions. */
export async function deletePatients(ownerEmail: string): Promise<void> {
  await getDb().delete(patients).where(eq(patients.ownerEmail, ownerEmail));
}
