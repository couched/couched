/** What was asked of the Coach and answered, kept where it was asked. */
import { randomUUID } from "node:crypto";

import { and, desc, eq, isNotNull, max, sql } from "drizzle-orm";

import { stillHere } from "../account/gone.js";
import { getDb, schema } from "../db/index.js";
import { PatientError } from "./errors.js";
import { LONGEST_LIST, type Tx } from "./store.js";
import type { CoachNote } from "./views.js";

const { coachNotes, patientSessions, practiceScenes, turns } = schema;

/** About a session, beside a practice scene, or in a chat at home. */
export type CoachPlace = { sessionId: string } | { sceneId: string } | { chatId: string };

const at = (place: CoachPlace) =>
  "chatId" in place
    ? eq(coachNotes.chatId, place.chatId)
    : "sessionId" in place
      ? eq(coachNotes.sessionId, place.sessionId)
      : eq(coachNotes.sceneId, place.sceneId);

interface About {
  /** The line it answers. */
  turnId?: string;
  /** A chat that had something in it already. */
  begun?: boolean;
}

/** Is there still somewhere to keep it? Held until the transaction is done, so it can't go in between. */
async function stillThere(
  tx: Tx,
  ownerEmail: string,
  place: CoachPlace,
  { turnId, begun }: About,
): Promise<boolean> {
  const held = async (
    table: typeof turns | typeof patientSessions | typeof practiceScenes,
    id: string,
  ) => {
    const found = await tx
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.id, id), eq(table.ownerEmail, ownerEmail)))
      .for("key share");
    return found.length > 0;
  };
  if (turnId) return held(turns, turnId);
  if ("sessionId" in place) return held(patientSessions, place.sessionId);
  if ("sceneId" in place) return held(practiceScenes, place.sceneId);
  if (!begun) return true;
  await oneAtATime(tx, place.chatId);
  const [note] = await tx
    .select({ id: coachNotes.id })
    .from(coachNotes)
    .where(and(eq(coachNotes.ownerEmail, ownerEmail), at(place)))
    .limit(1);
  return !!note;
}

/** A chat has no row of its own to lock, so adding to one and deleting it take turns here. */
const oneAtATime = (tx: Tx, chatId: string) =>
  tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${chatId}, 0))`);

/**
 * The caller has checked that the place is theirs, but it may have gone while
 * the Coach was thinking: a session or chat deleted, a line taken back. Then
 * nothing is kept, and this gives back false.
 */
export async function saveCoachNote(
  ownerEmail: string,
  place: CoachPlace,
  note: CoachNote,
  about: About = {},
): Promise<boolean> {
  return getDb().transaction(async (tx) => {
    await stillHere(tx, ownerEmail);
    if (!(await stillThere(tx, ownerEmail, place, about))) return false;
    await tx.insert(coachNotes).values({ id: randomUUID(), ownerEmail, ...note, ...place });
    if ("sceneId" in place)
      await tx
        .update(practiceScenes)
        .set({ usedAt: new Date() })
        .where(
          and(eq(practiceScenes.id, place.sceneId), eq(practiceScenes.ownerEmail, ownerEmail)),
        );
    return true;
  });
}

/** What was asked and answered there, oldest first. */
export async function coachNotesAt(ownerEmail: string, place: CoachPlace): Promise<CoachNote[]> {
  const rows = await getDb()
    .select({
      question: coachNotes.question,
      answer: coachNotes.answer,
      sources: coachNotes.sources,
      suggested: coachNotes.suggested,
    })
    .from(coachNotes)
    .where(and(eq(coachNotes.ownerEmail, ownerEmail), at(place)))
    .orderBy(desc(coachNotes.createdAt))
    .limit(60);
  return rows.reverse();
}

/** Their chats at home, the one used last first. A chat goes by its first question. */
export async function listCoachChats(
  ownerEmail: string,
): Promise<{ id: string; title: string; at: string }[]> {
  const rows = await getDb()
    .select({
      id: sql<string>`${coachNotes.chatId}`,
      title: sql<string>`left((array_agg(${coachNotes.question} order by ${coachNotes.createdAt}))[1], 120)`,
      at: max(coachNotes.createdAt),
    })
    .from(coachNotes)
    .where(and(eq(coachNotes.ownerEmail, ownerEmail), isNotNull(coachNotes.chatId)))
    .groupBy(coachNotes.chatId)
    .orderBy(desc(max(coachNotes.createdAt)))
    .limit(LONGEST_LIST);
  return rows.map(({ id, title, at: last }) => ({
    id,
    title,
    at: (last ?? new Date()).toISOString(),
  }));
}

export async function getCoachChat(ownerEmail: string, chatId: string): Promise<CoachNote[]> {
  const notes = await coachNotesAt(ownerEmail, { chatId });
  if (!notes.length) throw new PatientError("not-found", "That chat isn't here any more.", 404);
  return notes;
}

/** The Coach forgets it too. What was asked about sessions stays with them. */
export async function deleteCoachChat(ownerEmail: string, chatId: string): Promise<void> {
  await getDb().transaction(async (tx) => {
    await oneAtATime(tx, chatId);
    await tx.delete(coachNotes).where(and(eq(coachNotes.ownerEmail, ownerEmail), at({ chatId })));
  });
}

/** Every chat at home. What was asked beside a session or a scene stays with it. */
export async function deleteCoachChats(ownerEmail: string): Promise<void> {
  const chats = and(eq(coachNotes.ownerEmail, ownerEmail), isNotNull(coachNotes.chatId));
  await getDb().transaction(async (tx) => {
    const found = await tx
      .selectDistinct({ id: coachNotes.chatId })
      .from(coachNotes)
      .where(chats)
      .orderBy(coachNotes.chatId);
    for (const { id } of found) if (id) await oneAtATime(tx, id);
    await tx.delete(coachNotes).where(chats);
  });
}
