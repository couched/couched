/**
 * Looking at what was said: evaluating one reply, saying it again in other
 * words, how it landed, and disagreeing with a rating. None of it changes the
 * session; that is `in-session.ts`.
 */
import { and, eq, sql } from "drizzle-orm";

import { evaluateReply as evaluate, type Evaluation } from "../agents/evaluator.js";
import { getDb, schema } from "../db/index.js";
import type { ReplyAttempt } from "../db/schema.js";
import type { AnyApproachId, Band } from "../domain/approaches.js";
import { freeToSay, mentionsUnsaid } from "../domain/unsaid-leak.js";
import { type Options, PatientError } from "./errors.js";
import {
  inPlainWords,
  knowledgeFor,
  marked,
  notYetAsked,
  sameEyes,
  withMoreViews,
} from "./kept-feedback.js";
import {
  loadEarlier,
  loadPatient,
  loadSession,
  loadTurns,
  type SessionRow,
  trustAtStart,
  type TurnRow,
} from "./store.js";
import type { Landed } from "./views.js";

const { turns, sessionReviews, replyEvaluations } = schema;

/**
 * One reply, through the approaches asked for. Safety is looked at the first
 * time; asking for another approach later adds its view and changes nothing
 * already said. What has been written is kept.
 */
export async function evaluateReply(
  ownerEmail: string,
  sessionId: string,
  turnIdx: number,
  approaches: readonly AnyApproachId[],
  own: { view?: Band | null; aim?: string | null } = {},
  options: Options = {},
): Promise<Evaluation> {
  const { session, history, reply } = await replyIn(ownerEmail, sessionId, turnIdx);
  const before = await feedbackOn(ownerEmail, sessionId, turnIdx);
  const kept = before?.evaluation ?? null;
  // Asked once, before they've seen anything: after that it would only be an echo of the feedback.
  const aim = before ? before.aim : own.aim?.trim() || null;
  const wanted = kept ? notYetAsked(kept, approaches) : approaches;
  if (kept && !wanted.length) return kept;

  const evaluation = await evaluateWords(session, history, reply, wanted, kept, options, aim);
  return getDb().transaction(async (tx) => {
    // The reply may have been taken back, or replaced, while the model was thinking. Locked, so two views asked for at once both stay.
    const [still] = await tx
      .select({ id: turns.id })
      .from(turns)
      .where(eq(turns.id, reply.id))
      .limit(1)
      .for("update");
    if (!still) throw new PatientError("not-a-reply", "You took that reply back.", 409);
    const [now] = await tx
      .select({ evaluation: replyEvaluations.evaluation })
      .from(replyEvaluations)
      .where(thisReply(ownerEmail, sessionId, turnIdx))
      .limit(1);
    if (!now) {
      await tx
        .insert(replyEvaluations)
        .values({ sessionId, turnIdx, ownerEmail, ownView: own.view ?? null, aim, evaluation });
      return evaluation;
    }
    const merged = withMoreViews(now.evaluation, evaluation);
    await tx
      .update(replyEvaluations)
      .set({ evaluation: merged })
      .where(thisReply(ownerEmail, sessionId, turnIdx));
    return merged;
  });
}

/** Marks, or unmarks, one approach's rating of a reply as one they disagree with. */
export async function disagree(
  ownerEmail: string,
  sessionId: string,
  turnIdx: number,
  approach: string,
  on: boolean,
): Promise<string[]> {
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .select({ evaluation: replyEvaluations.evaluation, disagreed: replyEvaluations.disagreed })
      .from(replyEvaluations)
      .where(thisReply(ownerEmail, sessionId, turnIdx))
      .limit(1)
      .for("update");
    const disagreed = marked(row, approach, on);
    await tx
      .update(replyEvaluations)
      .set({ disagreed })
      .where(thisReply(ownerEmail, sessionId, turnIdx));
    return disagreed;
  });
}

/** What the therapist thought of their own reply, kept beside the evaluation. */
export async function setOwnView(
  ownerEmail: string,
  sessionId: string,
  turnIdx: number,
  ownView: Band,
): Promise<{ turnIdx: number; ownView: Band }> {
  const updated = await getDb()
    .update(replyEvaluations)
    .set({ ownView })
    .where(thisReply(ownerEmail, sessionId, turnIdx))
    .returning({ turnIdx: replyEvaluations.turnIdx });
  if (!updated.length) throw new PatientError("not-a-reply", "Evaluate that reply first.", 404);
  return { turnIdx, ownView };
}

/**
 * The same moment, said again in the therapist's own words, and evaluated the
 * same way. The session doesn't change: to carry on from the new words, say
 * them instead.
 */
export async function sayAgain(
  ownerEmail: string,
  sessionId: string,
  turnIdx: number,
  text: string,
  options: Options = {},
): Promise<Evaluation> {
  const { session, history, reply } = await replyIn(ownerEmail, sessionId, turnIdx);
  const first = await feedbackOn(ownerEmail, sessionId, turnIdx);
  if (!first) throw new PatientError("not-a-reply", "Evaluate that reply first.", 409);
  const evaluation = await evaluateWords(
    session,
    history,
    { ...reply, text },
    sameEyes(first.evaluation),
    null,
    options,
    first.aim,
  );
  const attempt: ReplyAttempt = { text, evaluation };
  return getDb().transaction(async (tx) => {
    // As when it was evaluated: the reply may have been taken back, or replaced, meanwhile.
    const [still] = await tx
      .select({ id: turns.id })
      .from(turns)
      .where(eq(turns.id, reply.id))
      .limit(1)
      .for("update");
    if (!still) throw new PatientError("not-a-reply", "You took that reply back.", 409);
    const kept = await tx
      .update(replyEvaluations)
      .set({ attempts: sql`${replyEvaluations.attempts} || ${JSON.stringify([attempt])}::jsonb` })
      .where(thisReply(ownerEmail, sessionId, turnIdx))
      .returning({ turnIdx: replyEvaluations.turnIdx });
    if (!kept.length) throw new PatientError("not-a-reply", "Evaluate that reply first.", 409);
    return evaluation;
  });
}

/** Trust moves less than this and they stayed where they were. */
const MOVED = 0.03;

/** How a reply landed with the patient: shown only after the session, and never anything still unsaid. */
export async function howItLanded(
  ownerEmail: string,
  sessionId: string,
  turnIdx: number,
): Promise<Landed> {
  const { session, history } = await replyIn(ownerEmail, sessionId, turnIdx);
  if (session.status !== "ended")
    throw new PatientError(
      "session-open",
      "End the session first; what the patient felt comes after.",
      409,
    );
  const after = history.find(
    (turn) => turn.idx > turnIdx && turn.speaker === "patient" && turn.meta,
  );
  if (!after?.meta)
    throw new PatientError("not-a-reply", "They left before they could take that in.", 404);
  const patient = await loadPatient(ownerEmail, session.patientId);
  const before =
    history.findLast((turn) => turn.idx < turnIdx && turn.meta)?.meta?.trust ??
    (await trustAtStart(ownerEmail, patient.id, session.number));
  const change = after.meta.trust - before;
  const held = patient.profile.unsaid.filter((item) => !patient.state.disclosed.includes(item.id));
  // What the therapist typed doesn't count as said, in a reply or in a change they asked for: they could have guessed.
  const aloud = [
    freeToSay(patient.profile),
    ...[
      ...(await loadEarlier(ownerEmail, patient.id, session.number)).flatMap(
        (earlier) => earlier.turns,
      ),
      ...history,
    ]
      .filter((turn) => turn.speaker === "patient")
      .map((turn) => turn.text),
  ].join(" ");
  const felt = after.meta.felt?.trim() || null;
  return {
    moved: change > MOVED ? "opened" : change < -MOVED ? "pulled-back" : "same",
    felt: felt && !mentionsUnsaid(felt, held, aloud) ? felt : null,
  };
}

const thisReply = (ownerEmail: string, sessionId: string, turnIdx: number) =>
  and(
    eq(replyEvaluations.sessionId, sessionId),
    eq(replyEvaluations.turnIdx, turnIdx),
    eq(replyEvaluations.ownerEmail, ownerEmail),
  );

async function replyIn(ownerEmail: string, sessionId: string, turnIdx: number) {
  const session = await loadSession(ownerEmail, sessionId);
  const history = await loadTurns(ownerEmail, sessionId);
  return { session, history, reply: therapistReply(history, turnIdx) };
}

export async function feedbackOn(ownerEmail: string, sessionId: string, turnIdx: number) {
  const [kept] = await getDb()
    .select({
      evaluation: replyEvaluations.evaluation,
      attempts: replyEvaluations.attempts,
      aim: replyEvaluations.aim,
    })
    .from(replyEvaluations)
    .where(thisReply(ownerEmail, sessionId, turnIdx))
    .limit(1);
  return kept ?? null;
}

/** What the feedback on the whole session said about this reply, if it was one of its moments. */
async function reviewOf(
  ownerEmail: string,
  sessionId: string,
  turnIdx: number,
): Promise<string | null> {
  const [row] = await getDb()
    .select({ review: sessionReviews.review })
    .from(sessionReviews)
    .where(and(eq(sessionReviews.sessionId, sessionId), eq(sessionReviews.ownerEmail, ownerEmail)))
    .limit(1);
  const moment = row?.review.summary.moments.find((candidate) => candidate.turnIdx === turnIdx);
  return moment
    ? `${moment.what}${moment.tryInstead ? ` Try: ${moment.tryInstead}` : " This went well."}`
    : null;
}

/** Evaluates these words at this place in the session, from what was known then. */
async function evaluateWords(
  session: SessionRow,
  history: TurnRow[],
  reply: TurnRow,
  approaches: readonly AnyApproachId[],
  known: Evaluation | null,
  options: Options,
  aim: string | null,
): Promise<Evaluation> {
  const patient = await loadPatient(session.ownerEmail, session.patientId);
  const before = history.filter((turn) => turn.idx < reply.idx);
  // The very words that were said, not others tried at the same moment.
  const asSaid = history.some((turn) => turn.idx === reply.idx && turn.text === reply.text);
  const silent = /^[\s.…]+$/.test(reply.text);
  const earlier = await loadEarlier(session.ownerEmail, patient.id, session.number);
  const { evaluation } = await evaluate({
    approaches,
    heard:
      asSaid && silent
        ? (history.find((turn) => turn.idx > reply.idx && turn.speaker === "patient")?.text ?? null)
        : null,
    reviewed: asSaid ? await reviewOf(session.ownerEmail, session.id, reply.idx) : null,
    ...(known ? { known } : {}),
    aim,
    client: patient.profile.intake,
    sessionNumber: session.number,
    turns: [...before, reply].map(({ speaker, kind, text, nonverbal }) => ({
      speaker,
      kind,
      text,
      nonverbal,
    })),
    earlier,
    ...(await knowledgeFor([...earlier.flatMap((past) => past.turns), ...before, reply])),
    ...options,
  }).catch(inPlainWords);
  return evaluation;
}

export function therapistReply(history: TurnRow[], turnIdx: number): TurnRow {
  const reply = history.find((turn) => turn.idx === turnIdx);
  if (reply?.speaker !== "therapist")
    throw new PatientError("not-a-reply", "That isn't one of your replies in this session.", 404);
  return reply;
}
