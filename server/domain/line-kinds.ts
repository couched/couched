/**
 * What a line in a session is, when that matters later. Kept beside the text,
 * so nothing in the app depends on how a note happens to be worded.
 */
export const LINE_KINDS = [
  "fifteen-left",
  "five-left",
  "running-over",
  "time-up",
  /** Time was up, and the therapist chose to carry on. */
  "kept-talking",
  /** The therapist changed the patient in the middle of a session. */
  "changed",
] as const;

export type LineKind = (typeof LINE_KINDS)[number];

/** The part of a line the rules look at. */
export interface KindOfLine {
  speaker: string;
  kind?: LineKind | null;
}

/** Whether they chose to carry on past the hour: from then on there is no limit. */
export const keptTalking = (lines: Pick<KindOfLine, "kind">[]): boolean =>
  lines.some(({ kind }) => kind === "kept-talking");
