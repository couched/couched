import type { AgentEngine } from "@agent-native/core/agent/engine";

/** Something a person asked for that can't be done, in words for them. */
export class PatientError extends Error {
  constructor(
    readonly code:
      | "not-found"
      | "session-open"
      | "session-ended"
      | "not-a-reply"
      | "not-an-approach",
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "PatientError";
  }
}

/** The session is no longer what it was when this began: a double click, another tab, or something taken back meanwhile. */
export const movedOn = () =>
  new PatientError("session-ended", "That session has moved on. Reload to see where it is.", 409);

export interface Options {
  /** Override the configured engine, for tests. */
  engine?: AgentEngine;
}
