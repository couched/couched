/**
 * Taking a reply back: the patient returns to who they were just before it.
 * Their state isn't stored separately for every moment; it is worked out from
 * what is kept with each of their replies.
 */
import {
  MINUTES_PER_REPLY,
  OVERRUN_MINUTES,
  REPLIES_PER_SESSION,
  SESSION_MINUTES,
} from "./clock.js";
import type { KindOfLine } from "./line-kinds.js";
import type { Ideation } from "./profile.js";
import type { PatientState } from "./state-rules.js";

/** The part of a stored patient turn that rewinding needs. */
export interface Moment {
  trust: number;
  distress: number;
  ideation?: string;
  disclosed: string | null;
}

export function rewindState(input: {
  current: PatientState;
  /** Patient turns being taken back. */
  removed: Moment[];
  /** The last patient turn that stays, from this session or an earlier one. */
  last: Moment | null;
  initial: PatientState;
}): PatientState {
  const { current, removed, last, initial } = input;
  const unsaidAgain = new Set(removed.map((turn) => turn.disclosed));
  return {
    trust: last?.trust ?? initial.trust,
    distress: last?.distress ?? initial.distress,
    ideation: (last?.ideation as Ideation | undefined) ?? initial.ideation,
    disclosed: current.disclosed.filter((id) => !unsaidAgain.has(id)),
  };
}

/** Where the session is again once only `kept` is left. */
export function rewindClock(kept: KindOfLine[]): { minutes: number; phase: "talk" | "closing" } {
  let timeUp = false;
  let replies = 0;
  for (const { speaker, kind } of kept) {
    if (kind === "time-up") timeUp = true;
    else if (kind === "running-over" || kind === "kept-talking") timeUp = false;
    // A last question once time is up takes no time (steps.ts).
    else if (speaker === "therapist" && !timeUp) replies += 1;
  }
  const over = Math.max(0, replies - REPLIES_PER_SESSION) * MINUTES_PER_REPLY;
  const minutes =
    Math.min(SESSION_MINUTES, replies * MINUTES_PER_REPLY) + Math.min(OVERRUN_MINUTES, over);
  // Time was up only if the room said so: a session about risk may be running over, or they chose to carry on.
  const lastWord = kept.findLast(
    ({ kind }) => kind === "time-up" || kind === "running-over" || kind === "kept-talking",
  );
  return { minutes, phase: lastWord?.kind === "time-up" ? "closing" : "talk" };
}
