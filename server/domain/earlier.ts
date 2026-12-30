/**
 * Earlier sessions, as they were said. The patient, the Coach and the feedback
 * all read the same words, so nobody has to rely on an impression of them, and
 * a therapist who remembers something correctly is never told it didn't happen.
 */
export interface EarlierTurn {
  speaker: "therapist" | "patient" | "note";
  text: string;
  nonverbal?: string | null;
}

export interface EarlierSession {
  number: number;
  turns: EarlierTurn[];
}

/** What happened to them before a session, since the one before it. */
export interface LivedWeek {
  number: number;
  happened: string;
}

/** What the two of them said, without the notes in between. */
export const spokenIn = (turns: EarlierTurn[]) =>
  turns.flatMap(({ speaker, ...said }) => (speaker === "note" ? [] : [{ speaker, ...said }]));

/** About eight full sessions. Beyond that the oldest are left out, and the prompt says so. */
export const MAX_EARLIER_WORDS = 9000;

export function sessionLines(
  turns: EarlierTurn[],
  names: { therapist: string; patient: string },
): string {
  return turns
    .map((turn) => {
      if (turn.speaker === "note") return `(${turn.text})`;
      if (turn.speaker === "therapist") return `${names.therapist}: ${turn.text}`;
      return `${names.patient}: ${turn.nonverbal ? `(${turn.nonverbal}) ` : ""}${turn.text}`;
    })
    .join("\n");
}

/** The transcripts of earlier sessions, oldest first, as many of the latest as fit. Empty when there are none. */
export function earlierTranscripts(
  sessions: EarlierSession[],
  names: { therapist: string; patient: string },
  maxWords = MAX_EARLIER_WORDS,
): string {
  const kept: string[] = [];
  let words = 0;
  for (const session of [...sessions].sort((a, b) => b.number - a.number)) {
    const text = sessionLines(session.turns, names);
    words += text.split(/\s+/).length;
    if (kept.length && words > maxWords) {
      kept.unshift(`(Session ${session.number} and before: too long ago to include here.)`);
      break;
    }
    kept.unshift(`## Session ${session.number}\n${text}`);
  }
  return kept.join("\n\n");
}
