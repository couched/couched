/** The session as the page holds it: what the server sent, plus each step as it happens. */
import type { SessionView, Step } from "./api";

/** Adds what a message, or ending the session, led to. The server numbers turns in the same order. */
export function applyStep(session: SessionView, said: string | null, step: Step): SessionView {
  const turns = [...session.turns];
  let idx = (turns.at(-1)?.idx ?? -1) + 1;
  if (said !== null && step.therapistIdx !== null) {
    turns.push({ idx: step.therapistIdx, speaker: "therapist", text: said, nonverbal: null });
    idx = step.therapistIdx + 1;
  }
  for (const event of step.events) {
    if (event.kind === "coach") continue;
    turns.push({
      idx: idx++,
      speaker: event.kind,
      text: event.text,
      nonverbal: event.kind === "patient" ? event.nonverbal : null,
    });
  }
  const ended = step.phase === "ended";
  return {
    ...session,
    turns,
    status: ended ? "ended" : "open",
    walkedOut: step.walkedOut,
    phase: step.phase === "ended" ? session.phase : step.phase,
    minutes: step.minutes,
    clock: step.clock,
  };
}

const PALETTES = ["ruth", "marcus", "ines", "owen", "priya", "theo"] as const;

/** Each patient keeps the same two colours everywhere. */
export function palette(patientId: string): (typeof PALETTES)[number] {
  let sum = 0;
  for (const char of patientId) sum = (sum * 31 + char.charCodeAt(0)) >>> 0;
  return PALETTES[sum % PALETTES.length]!;
}
