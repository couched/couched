/** "What could I say?": words for the moment they're in, kept with what they've asked the Coach. */
import { suggestReplies } from "../agents/suggester.js";
import { saveCoachNote } from "./coach-notes.js";
import { type Options, PatientError } from "./errors.js";
import { loadEarlier, loadSession, loadTurns } from "./store.js";
import type { Suggestions } from "./views.js";

export const ASKED = "What could I say?";

export async function suggest(
  ownerEmail: string,
  sessionId: string,
  options: Options = {},
): Promise<Suggestions> {
  const session = await loadSession(ownerEmail, sessionId);
  if (session.status === "ended")
    throw new PatientError("session-ended", "That session has ended.", 409);
  const [turns, earlier] = await Promise.all([
    loadTurns(ownerEmail, sessionId),
    loadEarlier(ownerEmail, session.patientId, session.number),
  ]);
  const last = turns.findLast((turn) => turn.speaker !== "note");
  if (last?.speaker !== "patient")
    throw new PatientError("not-a-reply", "They haven’t said anything yet to answer.", 409);

  const { suggestions } = await suggestReplies({
    sessionNumber: session.number,
    turns,
    earlier,
    phase: session.phase,
    ...options,
  });
  const suggested = { to: last.text, turnIdx: last.idx, suggestions };
  const kept = await saveCoachNote(
    ownerEmail,
    { sessionId },
    {
      question: ASKED,
      // In words too, so the Coach can be asked about them afterwards.
      answer: suggestions.map(({ name, say, why }) => `${name}: “${say}” ${why}`).join("\n"),
      sources: [],
      suggested,
    },
    { turnId: last.id },
  );
  if (!kept)
    throw new PatientError("not-a-reply", "You took that moment back. Ask again from here.", 409);
  return suggested;
}
