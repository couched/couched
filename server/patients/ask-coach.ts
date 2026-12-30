/** One turn with the Coach: gather what it may know, ask, and keep the answer where it belongs. */
import { randomUUID } from "node:crypto";

import { coachTurn, type CoachInput } from "../agents/coach.js";
import type { CoachAction } from "../domain/coach-actions.js";
import { recent } from "../domain/recent.js";
import { citations, gatherForCoach } from "../rag/gather.js";
import type { Passage } from "../rag/search.js";
import { casebook } from "./casebook.js";
import { coachContext } from "./coach-context.js";
import { type CoachPlace, saveCoachNote } from "./coach-notes.js";
import type { Options } from "./errors.js";
import { coachScene } from "./practice.js";
import type { CoachAnswer } from "./views.js";

/** Enough to follow the thread. More would cost more each time and answer no better. */
const FOLLOWS = { messages: 16, characters: 24_000 };

/** What the kept chat says when the Coach went straight to doing it. */
const DOING: Partial<Record<CoachAction, string>> = {
  create_from_description: "Creating a patient from that.",
  create_random: "Creating a random patient.",
  start_session: "Starting the session.",
  change_patient: "Changing your patient.",
  practise_skill: "Opening practice.",
};

export interface CoachQuestion extends Pick<
  CoachInput,
  "message" | "history" | "about" | "awaitingDescription"
> {
  /** Where it was asked: about a session, a practice scene, or in a chat at home (null starts one). */
  sessionId: string | null;
  sceneId: string | null;
  chatId: string | null;
}

export async function askCoach(
  ownerEmail: string,
  question: CoachQuestion,
  options: Options = {},
): Promise<CoachAnswer> {
  const { message, about, awaitingDescription, sessionId, sceneId, chatId } = question;
  const [{ patients, toPractise, room, reviewed }, practising, seen] = await Promise.all([
    coachContext(ownerEmail, sessionId),
    sceneId ? coachScene(ownerEmail, sceneId) : null,
    casebook(ownerEmail, { sessionId, sceneId, chatId }),
  ]);
  const references = await findPassages(
    message,
    room?.lastPatientText ?? practising?.lastPatientText ?? null,
  );
  const { turn } = await coachTurn({
    message,
    history: recent(question.history, FOLLOWS),
    patients,
    toPractise,
    room,
    reviewed,
    casebook: seen,
    about: about ?? null,
    scene: practising?.scene ?? null,
    awaitingDescription,
    references,
    ...options,
  });

  const sources = citations(
    references.filter(({ id }) => turn.sources.includes(id)).map(watchable),
  );
  const place: CoachPlace = sessionId
    ? { sessionId }
    : sceneId
      ? { sceneId }
      : { chatId: chatId ?? randomUUID() };
  const homeChat = "chatId" in place ? place.chatId : null;
  const answer = turn.reply.trim() || (homeChat ? DOING[turn.action] : undefined);
  const kept =
    !!answer &&
    (await saveCoachNote(
      ownerEmail,
      place,
      { question: message, answer, sources },
      { begun: chatId !== null },
    ));
  return { ...turn, sources, chatId: kept ? homeChat : null };
}

/** Without the knowledge base the Coach still answers, only without sources. */
async function findPassages(message: string, lastPatientText: string | null): Promise<Passage[]> {
  try {
    return await gatherForCoach({ message, lastPatientText });
  } catch (error) {
    console.warn(
      "[coach] knowledge base unavailable:",
      error instanceof Error ? error.message : error,
    );
    return [];
  }
}

/** A passage from a recorded session links to the recording. */
const watchable = (passage: Passage): Passage =>
  passage.kind === "examples" && typeof passage.meta.videoUrl === "string"
    ? { ...passage, url: passage.meta.videoUrl }
    : passage;
