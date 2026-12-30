/**
 * The feedback on an ended session: written once by the reviewer and kept.
 * Nothing still unsaid is in it; what came out this session is.
 */
import { and, desc, eq, lt } from "drizzle-orm";

import {
  type ReviewTurn,
  type RiskSeen,
  reviewSession as writeReview,
} from "../agents/reviewer.js";
import { getDb, schema } from "../db/index.js";
import type { StoredRef, StoredReview } from "../db/schema.js";
import type { EarlierTurn } from "../domain/earlier.js";
import { keptTalking } from "../domain/line-kinds.js";
import { type Ideation, ideationRank } from "../domain/profile.js";
import {
  bodyInDanger,
  riskUnspoken,
  riskVoiced,
  riskWords,
  tooEarlyForRisk,
} from "../domain/risk.js";
import type { SkillId } from "../domain/skills.js";
import { gatherForReview, type ReviewKnowledge } from "../rag/gather.js";
import type { Passage } from "../rag/search.js";
import { movedOn, type Options, PatientError } from "./errors.js";
import { getSession } from "./sessions.js";
import { loadEarlier, loadRoom, type Room, trustAtStart, type TurnRow } from "./store.js";
import type { SessionView } from "./views.js";

const { patientSessions, sessionReviews } = schema;

export async function keptReview(
  ownerEmail: string,
  sessionId: string,
  /** When they were found to have stopped: feedback from before that missed the most important thing. */
  since: Date | null = null,
): Promise<StoredReview | null> {
  const [row] = await getDb()
    .select({ review: sessionReviews.review, createdAt: sessionReviews.createdAt })
    .from(sessionReviews)
    .where(and(eq(sessionReviews.sessionId, sessionId), eq(sessionReviews.ownerEmail, ownerEmail)))
    .limit(1);
  return row && !(since && row.createdAt < since) ? row.review : null;
}

export async function getReview(
  ownerEmail: string,
  sessionId: string,
  options: Options = {},
): Promise<{ stored: StoredReview; session: SessionView }> {
  const room = await loadRoom(ownerEmail, sessionId);
  if (room.session.status !== "ended")
    throw new PatientError("session-open", "End the session first; feedback comes after.", 409);
  const view = await getSession(ownerEmail, sessionId);
  const stored =
    (await keptReview(ownerEmail, sessionId, room.session.stoppedAt)) ??
    (await saveReview(room, await reviewOf(room, view, options)));
  return { stored, session: view };
}

/**
 * Saves it only if it is still about the session as it stands: a reply may have
 * been taken back while it was being written, and then it is about things nobody
 * said. Two tabs asking at once both write; the first wins and both show it.
 */
async function saveReview({ session, patient }: Room, review: StoredReview): Promise<StoredReview> {
  const { id: sessionId, ownerEmail } = session;
  await getDb().transaction(async (tx) => {
    const [now] = await tx
      .select({ version: patientSessions.version })
      .from(patientSessions)
      .where(and(eq(patientSessions.id, sessionId), eq(patientSessions.ownerEmail, ownerEmail)))
      .for("update");
    if (now?.version !== session.version) throw movedOn();
    if (session.stoppedAt)
      await tx
        .delete(sessionReviews)
        .where(
          and(
            eq(sessionReviews.sessionId, sessionId),
            eq(sessionReviews.ownerEmail, ownerEmail),
            lt(sessionReviews.createdAt, session.stoppedAt),
          ),
        );
    await tx
      .insert(sessionReviews)
      .values({ sessionId, patientId: patient.id, ownerEmail, review })
      .onConflictDoNothing();
  });
  return (await keptReview(ownerEmail, sessionId)) ?? review;
}

async function reviewOf(
  { session, patient, history }: Room,
  view: SessionView,
  options: Options,
): Promise<StoredReview> {
  const { profile, state } = patient;
  const said = history.map(({ speaker, text, meta }) => ({
    speaker,
    text,
    ideation: meta?.ideation,
    told: meta?.told,
  }));
  const earlier = await loadEarlier(session.ownerEmail, patient.id, session.number);
  const riskSeen = riskIn(said, [...earlier.flatMap((before) => before.turns), ...said]);
  const stillHolding = profile.unsaid.some((item) => !state.disclosed.includes(item.id));
  const turns = history.map(toReviewTurn);
  const [knowledge, start] = await Promise.all([
    knowledgeForReview(turns, riskSeen),
    trustAtStart(session.ownerEmail, patient.id, session.number),
  ]);
  const { summary } = await writeReview({
    intake: profile.intake,
    stillHolding,
    riskSeen,
    grave: history.some(
      ({ meta }) =>
        !!meta?.ideation &&
        ideationRank(meta.ideation as Ideation) >= ideationRank("thoughts-method"),
    ),
    evaluated: view.evaluations.map(({ turnIdx, evaluation }) => ({
      turnIdx,
      said: evaluation.views
        .map(
          (seen) =>
            `${seen.name}, ${seen.rating ? `${seen.rating} out of 10` : seen.band}: ${seen.note}`,
        )
        .join(" "),
    })),
    turns,
    earlier,
    sessionNumber: session.number,
    minutes: session.minutes,
    endedBy: session.endedBy ?? "therapist",
    keptTalking: keptTalking(history),
    stopped: session.stoppedAt !== null,
    knowledge,
    ...options,
  });
  return {
    refs: storedRefs(
      [...summary.sources, ...summary.moments.map((moment) => moment.example)],
      [...knowledge.references, ...knowledge.examples],
    ),
    summary,
    trust: { start, end: history.findLast((turn) => turn.meta)?.meta?.trust ?? state.trust },
    // In the patient's own words from the transcript, never the hidden backstory behind them.
    cameOut: history
      .filter((turn) => turn.speaker === "patient" && turn.meta?.disclosed)
      .map((turn) => turn.text),
    stillHolding,
  };
}

function riskIn(said: Parameters<typeof riskVoiced>[0], sinceTheyMet: EarlierTurn[]): RiskSeen {
  if (riskVoiced(said)) return "voiced";
  if (tooEarlyForRisk(sinceTheyMet)) return "early";
  return riskUnspoken(said) ? "unspoken" : "none";
}

const toReviewTurn = ({ idx, speaker, kind, text, nonverbal, meta }: TurnRow): ReviewTurn => ({
  idx,
  speaker,
  kind,
  text,
  nonverbal,
  ...(speaker === "patient" && meta ? { trust: meta.trust } : {}),
});

/**
 * What the review is grounded in. Risk guidance only when risk was in play:
 * the patient had thoughts of suicide, or either of them talked about it.
 * Without a knowledge base (not built yet, or the embedder failed), the
 * review still runs, ungrounded.
 */
async function knowledgeForReview(
  turns: ReviewTurn[],
  riskSeen: RiskSeen,
): Promise<ReviewKnowledge> {
  const riskLines = turns
    .filter(({ speaker, text }) => speaker !== "note" && (riskWords(text) || bodyInDanger(text)))
    .map((turn) => turn.text);
  const textsOf = (speaker: ReviewTurn["speaker"]) =>
    turns.filter((turn) => turn.speaker === speaker).map((turn) => turn.text);
  const moments = turns.flatMap((turn, i) => {
    const before = turns[i - 1];
    return turn.speaker === "therapist" && before?.speaker === "patient"
      ? [{ patientText: before.text }]
      : [];
  });
  try {
    return await gatherForReview({
      therapistTexts: textsOf("therapist"),
      patientTexts: textsOf("patient"),
      moments,
      riskInPlay:
        riskLines.length || riskSeen === "voiced" || riskSeen === "unspoken"
          ? riskLines.slice(-2).join(" ")
          : null,
    });
  } catch (error) {
    console.warn(
      "[review] knowledge base unavailable; reviewing without it:",
      error instanceof Error ? error.message : error,
    );
    return { references: [], examples: [] };
  }
}

function storedRefs(ids: (string | null)[], passages: Passage[]): Record<string, StoredRef> {
  const byId = new Map(passages.map((passage) => [passage.id, passage]));
  const cited = [...new Set(ids)].flatMap((id) => (id && byId.get(id)) || []);
  return Object.fromEntries(
    cited.map(({ id, documentId, kind, title, headingPath, citation, url, text, meta }) => {
      const example = kind === "examples";
      const ref: StoredRef = {
        documentId,
        kind,
        title,
        headingPath,
        citation,
        url: example && typeof meta.videoUrl === "string" ? meta.videoUrl : url,
        text: example ? text : null,
        label: typeof meta.label === "string" ? meta.label.replace(/_/g, " ") : null,
      };
      return [id, ref];
    }),
  );
}

/** The skills recent feedback told them to practise, newest first. Reviews from before the list existed have none. */
export async function suggestedSkills(ownerEmail: string): Promise<SkillId[]> {
  const rows = await getDb()
    .select({ review: sessionReviews.review })
    .from(sessionReviews)
    .where(eq(sessionReviews.ownerEmail, ownerEmail))
    .orderBy(desc(sessionReviews.createdAt))
    .limit(12);
  return rows.flatMap(({ review }) => (review.summary.skill.id ? [review.summary.skill.id] : []));
}
