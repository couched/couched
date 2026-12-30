/** Feedback on one reply, kept: the same for a reply in a session and in a practice scene. */
import { type Evaluation, UnknownApproach } from "../agents/evaluator.js";
import type { KeptFeedback } from "../db/schema.js";
import type { AnyApproachId } from "../domain/approaches.js";
import { knowledgeForReply } from "../rag/gather.js";
import { PatientError } from "./errors.js";

/** While safety is in question no approach has a say, so there is nothing more to ask. */
export function notYetAsked(
  evaluation: Evaluation,
  approaches: readonly AnyApproachId[],
): AnyApproachId[] {
  const given = evaluation.views.map((view) => view.approach);
  return given.includes("safety") ? [] : approaches.filter((approach) => !given.includes(approach));
}

/** What is kept, with the views it didn't have yet. What was already said stays as it was. */
export const withMoreViews = (kept: Evaluation, evaluation: Evaluation): Evaluation => ({
  views: [
    ...kept.views,
    ...evaluation.views.filter(
      (view) => view.approach !== "safety" && notYetAsked(kept, [view.approach]).length,
    ),
  ],
  issue: kept.issue,
});

/** Through the same eyes as the first time, so the two can be compared. */
export function sameEyes(evaluation: Evaluation): AnyApproachId[] {
  const asked = evaluation.views.flatMap((view) =>
    view.approach === "safety" ? [] : [view.approach],
  );
  return asked.length ? asked : ["personCentred"];
}

export function marked(
  kept: Pick<KeptFeedback, "evaluation" | "disagreed"> | null | undefined,
  approach: string,
  on: boolean,
): string[] {
  if (!kept?.evaluation.views.some((view) => view.approach === approach))
    throw new PatientError(
      "not-found",
      "That reply hasn’t been evaluated from that point of view.",
      404,
    );
  return [...kept.disagreed.filter((other) => other !== approach), ...(on ? [approach] : [])];
}

export function inPlainWords(error: unknown): never {
  if (error instanceof UnknownApproach)
    throw new PatientError(
      "not-an-approach",
      "I don’t know that approach. Try its usual name.",
      422,
    );
  throw error;
}

/** The safety standard and the notes that fit, or none: an evaluation still works without the knowledge base. */
export async function knowledgeFor(said: Parameters<typeof knowledgeForReply>[0]) {
  try {
    return await knowledgeForReply(said);
  } catch (error) {
    console.warn(
      "[replies] knowledge base unavailable; going on without it:",
      error instanceof Error ? error.message : error,
    );
    return { standard: [], notes: [] };
  }
}
