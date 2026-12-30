/**
 * Replying in a practice scene, and looking at a reply: they answer and it is
 * judged on the one skill, it goes on or is taken back, and it can be
 * evaluated from several points of view, as in a session. The evaluations are
 * kept inside the scene, beside the reply they are about.
 */
import { and, eq } from "drizzle-orm";

import { evaluateReply, type Evaluation } from "../agents/evaluator.js";
import { judgeAttempt, type KnownPatient, type Scene } from "../agents/practice.js";
import { getDb, schema } from "../db/index.js";
import type { KeptFeedback, PracticeAttempt } from "../db/schema.js";
import type { AnyApproachId, Band } from "../domain/approaches.js";
import {
  leadingTo,
  MOST_REPLIES,
  type Placed,
  stillThere,
  triedAt,
  withoutFrom,
} from "../domain/practice-talk.js";
import { riskWords } from "../domain/risk.js";
import type { SkillId, Target } from "../domain/skills.js";
import { notesOn, safetyPassages } from "../rag/gather.js";
import type { Passage } from "../rag/search.js";
import { type Options, PatientError } from "./errors.js";
import {
  inPlainWords,
  knowledgeFor,
  marked,
  notYetAsked,
  sameEyes,
  withMoreViews,
} from "./kept-feedback.js";
import { knownPatient } from "./known.js";
import { asReply, getScene, named, sceneOf, targetOf } from "./practice.js";

const { practiceScenes } = schema;

type SceneRow = Awaited<ReturnType<typeof sceneOf>>;

/** Something else happened in the scene while this was being thought about. */
const sceneMovedOn = () =>
  new PatientError("not-a-reply", "This scene has moved on. Reload to see where it is.", 409);

/**
 * What they say next, answered and judged. With `insteadOf`, that reply and
 * everything after it are taken back first, and only once the new one is there.
 */
export async function answerPractice(
  ownerEmail: string,
  sceneId: string,
  text: string,
  ownView: Band | null,
  { insteadOf, ...options }: Options & { insteadOf?: number | undefined } = {},
) {
  const row = await sceneOf(ownerEmail, sceneId);
  const replaced = insteadOf === undefined ? null : replyIn(row, insteadOf);
  const after = replaced ? replaced.after : stillThere(row.attempts).at(-1)?.idx;
  const since = leadingTo(row.attempts, after);
  if (since.length >= MOST_REPLIES)
    throw new PatientError(
      "not-a-reply",
      "This scene has gone on long enough. Take a reply back, or try another one.",
      409,
    );
  const target = targetOf(row);
  const result = await judgeAttempt({
    target,
    scene: row.scene,
    text,
    since: since.map((earlier) => ({ text: earlier.text, answer: earlier.result.answer })),
    known: await stillKnown(row),
    before: triedAt(row.attempts, after).map((other) => ({
      text: other.text,
      band: other.result.band,
    })),
    references: await referencesFor(target, row.scene, since),
    ...options,
  });
  // Said again in the card first: that evaluation stays with the words.
  const tried = replaced?.feedback?.attempts.findLast((attempt) => attempt.text === text);
  const reply: PracticeAttempt = {
    text,
    ownView,
    result,
    ...(after === undefined ? {} : { after }),
    ...(tried
      ? {
          feedback: {
            evaluation: tried.evaluation,
            aim: replaced?.feedback?.aim ?? null,
            attempts: [],
            disagreed: [],
          },
        }
      : {}),
  };
  const attempts = await change(ownerEmail, sceneId, (now) => {
    if (stateOf(now) !== stateOf(row.attempts)) throw sceneMovedOn();
    return [...(replaced ? withoutFrom(now, replaced.idx) : now), reply];
  });
  const shown = asReply({ ...reply, idx: attempts.length - 1 }, target);
  return { ...shown.result, idx: shown.idx, feedback: shown.feedback };
}

/** Which replies there are, and which were taken back. */
const stateOf = (attempts: PracticeAttempt[]) =>
  attempts.map(({ back }) => (back ? "-" : "+")).join("");

/** Takes back a reply and everything after it. */
export async function takeBackPractice(ownerEmail: string, sceneId: string, idx: number) {
  const { text } = replyIn(await sceneOf(ownerEmail, sceneId), idx);
  await change(ownerEmail, sceneId, (now) => withoutFrom(now, idx));
  return { text, scene: await getScene(ownerEmail, sceneId) };
}

/** What they think of their latest reply, if they say. */
export async function ratePractice(
  ownerEmail: string,
  sceneId: string,
  ownView: Band | null,
): Promise<{ ownView: Band | null }> {
  await change(ownerEmail, sceneId, (now) => {
    const last = stillThere(now).at(-1);
    if (!last) throw new PatientError("not-found", "Nothing to rate here yet.", 404);
    return changed(now, last.idx, { ownView });
  });
  return { ownView };
}

/** One reply from several points of view, as in a session: what has been written is kept. */
export async function evaluatePractice(
  ownerEmail: string,
  sceneId: string,
  idx: number,
  approaches: readonly AnyApproachId[],
  own: { aim?: string | null } = {},
  options: Options = {},
): Promise<Evaluation> {
  const row = await sceneOf(ownerEmail, sceneId);
  const reply = replyIn(row, idx);
  const kept = reply.feedback;
  const wanted = kept ? notYetAsked(kept.evaluation, approaches) : approaches;
  if (kept && !wanted.length) return kept.evaluation;
  const aim = kept ? kept.aim : own.aim?.trim() || null;
  const evaluation = await evaluateWords(row, reply, wanted, kept?.evaluation, aim, options);
  const now = await changeFeedback(ownerEmail, sceneId, idx, (feedback) =>
    feedback
      ? { ...feedback, evaluation: withMoreViews(feedback.evaluation, evaluation) }
      : { evaluation, aim, attempts: [], disagreed: [] },
  );
  return now.evaluation;
}

/** Other words for the same moment, evaluated the same way. The scene doesn't change. */
export async function sayAgainInPractice(
  ownerEmail: string,
  sceneId: string,
  idx: number,
  text: string,
  options: Options = {},
): Promise<Evaluation> {
  const row = await sceneOf(ownerEmail, sceneId);
  const reply = replyIn(row, idx);
  const { feedback } = reply;
  if (!feedback) throw notEvaluated();
  const evaluation = await evaluateWords(
    row,
    { ...reply, text },
    sameEyes(feedback.evaluation),
    undefined,
    feedback.aim,
    options,
  );
  await changeFeedback(ownerEmail, sceneId, idx, (now) => {
    if (!now) throw notEvaluated();
    return { ...now, attempts: [...now.attempts, { text, evaluation }] };
  });
  return evaluation;
}

/** Marks, or unmarks, one approach's rating as one they disagree with. */
export async function disagreeInPractice(
  ownerEmail: string,
  sceneId: string,
  idx: number,
  approach: string,
  on: boolean,
): Promise<string[]> {
  const now = await changeFeedback(ownerEmail, sceneId, idx, (feedback) => {
    const disagreed = marked(feedback, approach, on);
    if (!feedback) throw notEvaluated();
    return { ...feedback, disagreed };
  });
  return now.disagreed;
}

const notEvaluated = () => new PatientError("not-a-reply", "Evaluate that reply first.", 409);

function replyIn({ attempts }: Pick<SceneRow, "attempts">, idx: number): Placed<PracticeAttempt> {
  const reply = attempts[idx];
  if (!reply)
    throw new PatientError("not-a-reply", "That isn't one of your replies in this scene.", 404);
  if (reply.back) throw new PatientError("not-a-reply", "You took that reply back.", 409);
  return { ...reply, idx };
}

const changed = (attempts: PracticeAttempt[], idx: number, more: Partial<PracticeAttempt>) =>
  attempts.map((reply, n) => (n === idx ? { ...reply, ...more } : reply));

/** Changes the replies as they are now, locked, so two things at once both stay. */
async function change(
  ownerEmail: string,
  sceneId: string,
  to: (now: PracticeAttempt[]) => PracticeAttempt[],
): Promise<PracticeAttempt[]> {
  const mine = and(eq(practiceScenes.id, sceneId), eq(practiceScenes.ownerEmail, ownerEmail));
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .select({ attempts: practiceScenes.attempts })
      .from(practiceScenes)
      .where(mine)
      .limit(1)
      .for("update");
    if (!row) throw new PatientError("not-found", "No scene with that id.", 404);
    const attempts = to(row.attempts);
    await tx.update(practiceScenes).set({ attempts, usedAt: new Date() }).where(mine);
    return attempts;
  });
}

async function changeFeedback(
  ownerEmail: string,
  sceneId: string,
  idx: number,
  to: (now: KeptFeedback | undefined) => KeptFeedback,
): Promise<KeptFeedback> {
  const attempts = await change(ownerEmail, sceneId, (now) =>
    // Taken back while the model was thinking: there is nothing left to say it about.
    changed(now, idx, { feedback: to(replyIn({ attempts: now }, idx).feedback) }),
  );
  return attempts[idx]!.feedback!;
}

/** Evaluates these words at this place in the scene, from what was known then. */
async function evaluateWords(
  row: SceneRow,
  reply: Placed<PracticeAttempt>,
  approaches: readonly AnyApproachId[],
  kept: Evaluation | undefined,
  aim: string | null,
  options: Options,
): Promise<Evaluation> {
  const { name, who, before, lines } = row.scene;
  const target = targetOf(row);
  const asSaid = row.attempts[reply.idx]?.text === reply.text;
  const turns = [
    ...lines,
    ...leadingTo(row.attempts, reply.after).flatMap(({ text, result }) => [
      { speaker: "therapist" as const, text },
      { speaker: "patient" as const, text: result.answer },
    ]),
    { speaker: "therapist" as const, text: reply.text },
  ].map((line) => ({ ...line, nonverbal: null }));
  const { evaluation } = await evaluateReply({
    approaches,
    client: {
      name,
      who,
      before,
      skill: named(target).name,
      known: (await stillKnown(row))?.text ?? null,
      judged: asSaid ? reply.result.note : null,
    },
    sessionNumber: 1,
    turns,
    heard: asSaid && /^[\s.…]+$/.test(reply.text) ? reply.result.answer : null,
    ...(kept ? { known: kept } : {}),
    aim,
    ...(await knowledgeFor(turns)),
    ...options,
  }).catch(inPlainWords);
  return evaluation;
}

/** Their own patient, unless they have been deleted since: the scene still works without. */
async function stillKnown({ ownerEmail, withWho }: SceneRow): Promise<KnownPatient | null> {
  if (!withWho?.patientId) return null;
  try {
    return await knownPatient(ownerEmail, withWho.patientId);
  } catch (error) {
    if (error instanceof PatientError && error.code === "not-found") return null;
    throw error;
  }
}

const ABOUT_SAFETY: SkillId[] = ["suicide", "violence", "safety-plan", "confidentiality"];

/** The safety standard when safety may be in question, and notes on what they're struggling with. */
async function referencesFor(
  target: Target,
  scene: Scene,
  since: PracticeAttempt[],
): Promise<Passage[]> {
  const said = [
    ...scene.lines.filter((line) => line.speaker === "patient").map((line) => line.text),
    ...since.map((reply) => reply.result.answer),
  ];
  const risky =
    ("id" in target && ABOUT_SAFETY.includes(target.id)) || [scene.truth, ...said].some(riskWords);
  try {
    const [standard, notes] = await Promise.all([
      risky ? safetyPassages() : Promise.resolve([]),
      notesOn([...said, scene.truth]),
    ]);
    return [...standard, ...notes.slice(0, 2)];
  } catch (error) {
    console.warn(
      "[practice] knowledge base unavailable; judging without it:",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}
