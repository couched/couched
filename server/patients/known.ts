/**
 * One of their own patients, as far as the therapist knows them: the email, how
 * they described them, and what was said in the sessions. A practice scene with
 * them is made from this and nothing else. The profile is never read here, so
 * a scene can't give away what the patient hasn't said.
 */
import type { KnownPatient } from "../agents/practice.js";
import { earlierTranscripts } from "../domain/earlier.js";
import { jobOnly } from "../domain/job-title.js";
import { firstOf, loadEarlier, loadPatient } from "./store.js";

/** Above any session's number. */
const EVERY_SESSION = 1_000_000;
/** Enough to know them by; a scene is a few lines. */
const WORDS = 3000;

export async function knownPatient(ownerEmail: string, patientId: string): Promise<KnownPatient> {
  const { id, name, profile } = await loadPatient(ownerEmail, patientId);
  const { age, pronouns, occupation, email, fromDescription } = profile.intake;
  const first = firstOf(name);
  const sessions = earlierTranscripts(
    await loadEarlier(ownerEmail, id, EVERY_SESSION),
    { therapist: "THERAPIST", patient: first.toUpperCase() },
    WORDS,
  );
  return {
    name: first,
    who: `${age}, ${jobOnly(occupation)}`,
    text: [
      `${name} (${pronouns}), ${age}, ${occupation}. Their email before the first session: "${email}"`,
      fromDescription ? `The therapist described them as: "${fromDescription}"` : "",
      sessions ? `What was said in their sessions:\n\n${sessions}` : "They haven't met yet.",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
