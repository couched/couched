/**
 * What the Coach has seen of the therapist's work, the way a supervisor who has
 * listened to the recordings would know it: the latest sessions word for word,
 * the points from older ones, and what they've talked about together before.
 * Only what was said in the room and the feedback given; never anything a
 * patient is holding back.
 */
import { and, asc, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";

import { getDb, schema } from "../db/index.js";
import { sessionLines } from "../domain/earlier.js";

const { patients, patientSessions, turns, sessionReviews, coachNotes } = schema;

/** About seven full sessions. */
const TRANSCRIPT_WORDS = 7000;
const SESSIONS = 30;
const NOTES = 24;

export interface Casebook {
  /** The latest sessions, word for word, newest first. Empty beside a session, where that session matters more. */
  transcripts: string;
  /** One line or two for every session with feedback. */
  points: string;
  /** Earlier conversations with the Coach. */
  talks: string;
}

const short = (text: string, words: number) => {
  const all = text.trim().split(/\s+/);
  return all.length > words ? `${all.slice(0, words).join(" ")}…` : all.join(" ");
};

export async function casebook(
  ownerEmail: string,
  at: { sessionId: string | null; sceneId?: string | null; chatId?: string | null },
): Promise<Casebook> {
  const db = getDb();
  const sessions = await db
    .select({
      id: patientSessions.id,
      number: patientSessions.number,
      status: patientSessions.status,
      endedBy: patientSessions.endedBy,
      stoppedAt: patientSessions.stoppedAt,
      name: patients.name,
      review: sessionReviews.review,
    })
    .from(patientSessions)
    .innerJoin(patients, eq(patientSessions.patientId, patients.id))
    .leftJoin(sessionReviews, eq(sessionReviews.sessionId, patientSessions.id))
    .where(
      and(
        eq(patientSessions.ownerEmail, ownerEmail),
        eq(patients.ownerEmail, ownerEmail),
        ...(at.sessionId ? [ne(patientSessions.id, at.sessionId)] : []),
      ),
    )
    .orderBy(desc(patientSessions.startedAt))
    .limit(SESSIONS);

  const points = sessions.flatMap(({ name, number, endedBy, stoppedAt, review }) => {
    if (!review) return [];
    const { moments, skill } = review.summary;
    const left = `${endedBy === "patient" ? " They walked out." : ""}${stoppedAt ? " They never came back." : ""}`;
    return [
      `- ${name}, session ${number}:${left} ${moments.map((moment) => moment.what).join(" ")} To practise: ${skill.name}.`,
    ];
  });

  const kept: string[] = [];
  if (!at.sessionId && !at.sceneId && sessions.length) {
    const said = await db
      .select({ sessionId: turns.sessionId, speaker: turns.speaker, text: turns.text })
      .from(turns)
      .where(
        and(
          eq(turns.ownerEmail, ownerEmail),
          inArray(
            turns.sessionId,
            sessions.slice(0, 12).map((session) => session.id),
          ),
        ),
      )
      .orderBy(asc(turns.idx));
    let words = 0;
    for (const { id, name, number, status } of sessions.slice(0, 12)) {
      const lines = said.filter((turn) => turn.sessionId === id);
      if (!lines.some((turn) => turn.speaker === "therapist")) continue;
      const text = sessionLines(lines, { therapist: "Them", patient: name.split(" ")[0] ?? name });
      words += text.split(/\s+/).length;
      if (kept.length && words > TRANSCRIPT_WORDS) break;
      kept.push(
        `## ${name}, session ${number}${status === "open" ? " (still open)" : ""}\n${text}`,
      );
    }
  }

  // What is on screen is already in the conversation, so only what was said elsewhere.
  const elsewhere = at.sessionId
    ? or(isNull(coachNotes.sessionId), ne(coachNotes.sessionId, at.sessionId))
    : at.sceneId
      ? or(isNull(coachNotes.sceneId), ne(coachNotes.sceneId, at.sceneId))
      : at.chatId
        ? or(isNull(coachNotes.chatId), ne(coachNotes.chatId, at.chatId))
        : undefined;
  const notes = await db
    .select({ question: coachNotes.question, answer: coachNotes.answer, name: patients.name })
    .from(coachNotes)
    .leftJoin(patientSessions, eq(coachNotes.sessionId, patientSessions.id))
    .leftJoin(patients, eq(patientSessions.patientId, patients.id))
    .where(and(eq(coachNotes.ownerEmail, ownerEmail), elsewhere))
    .orderBy(desc(coachNotes.createdAt))
    .limit(NOTES);
  const talks = notes
    .reverse()
    .map(
      ({ question, answer, name }) =>
        `- ${name ? `About ${name}. ` : ""}Them: "${short(question, 60)}" You: "${short(answer, 45)}"`,
    );

  return { transcripts: kept.join("\n\n"), points: points.join("\n"), talks: talks.join("\n") };
}
