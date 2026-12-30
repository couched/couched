/** What the Coach may know: the patients there are and, about a session, what was said in the room and the feedback given. Never what a patient is hiding. */
import type { CoachPatient } from "../agents/coach.js";
import { earlierTranscripts } from "../domain/earlier.js";
import type { SkillId } from "../domain/skills.js";
import { getPatientFile, listPatients } from "./patients.js";
import { reviewView } from "./review-view.js";
import { keptReview, suggestedSkills } from "./reviews.js";
import { getSession } from "./sessions.js";
import { firstOf, loadEarlier } from "./store.js";
import type { Evaluation, SessionView } from "./views.js";

export interface CoachContext {
  patients: CoachPatient[];
  /** Skills recent feedback told them to practise, newest first. */
  toPractise: SkillId[];
  /** The session they are in. */
  room: {
    patientId: string;
    patientName: string;
    about: string;
    number: number;
    transcript: string;
    earlier: string;
    lastPatientText: string | null;
  } | null;
  /** Or the ended one they are asking about. */
  reviewed: {
    patientName: string;
    about: string;
    number: number;
    transcript: string;
    earlier: string;
    feedback: string | null;
  } | null;
}

export async function coachContext(
  ownerEmail: string,
  sessionId: string | null,
): Promise<CoachContext> {
  const [list, toPractise] = await Promise.all([
    listPatients(ownerEmail),
    suggestedSkills(ownerEmail),
  ]);
  const patients = list.map(({ id, name, oneLine, sessions, openSessionId, stopped }) => ({
    id,
    name,
    oneLine,
    sessions,
    inSession: openSessionId !== null,
    stopped,
  }));
  if (!sessionId) return { patients, toPractise, room: null, reviewed: null };

  const view = await getSession(ownerEmail, sessionId);
  const { patientId, patientName, number } = view;
  const transcript = transcriptOf(view);
  const { intake } = await getPatientFile(ownerEmail, patientId);
  const about = `${intake.name} (${intake.pronouns}), ${intake.age}, ${intake.occupation}. Their email before the first session: "${intake.email}"`;
  const earlier = earlierTranscripts(await loadEarlier(ownerEmail, patientId, number), {
    therapist: "You",
    patient: firstOf(patientName),
  });
  if (view.status === "open") {
    const lastPatientText = view.turns.findLast((turn) => turn.speaker === "patient")?.text ?? null;
    return {
      patients,
      toPractise,
      room: { patientId, patientName, about, number, transcript, earlier, lastPatientText },
      reviewed: null,
    };
  }
  const review = await keptReview(ownerEmail, sessionId);
  return {
    patients,
    toPractise,
    room: null,
    reviewed: {
      patientName,
      about,
      number,
      transcript,
      earlier,
      feedback: review && reviewView(review, view).text,
    },
  };
}

function transcriptOf(view: SessionView): string {
  const first = firstOf(view.patientName);
  const evaluated = new Map(
    view.evaluations.map(({ turnIdx, evaluation, aim }) => [
      turnIdx,
      `${aim ? `\n  [What they wanted to do here, in their words: "${aim}"]` : ""}\n  [Evaluation they asked for: ${evaluationText(evaluation)}]`,
    ]),
  );
  return view.turns
    .map(({ idx, speaker, text, nonverbal }) => {
      if (speaker === "note") return `(${text})`;
      if (speaker === "patient") return `${first}: ${nonverbal ? `(${nonverbal}) ` : ""}${text}`;
      return `You: ${text}${evaluated.get(idx) ?? ""}`;
    })
    .join("\n");
}

const evaluationText = ({ views, issue }: Evaluation): string =>
  [
    ...views.map(
      (view) =>
        `${view.name}, ${view.rating ? `${view.rating} out of 10` : view.band}: ${view.note} Could have said: ${view.alternatives.map((line) => `"${line}"`).join(" or ")}`,
    ),
    ...(issue ? [`Practice issue, ${issue.label}: ${issue.note}`] : []),
  ].join(" ");
