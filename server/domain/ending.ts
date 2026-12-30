/** Undoing only the end of a session: everything up to the goodbye stays. */
import type { KindOfLine } from "./line-kinds.js";

/**
 * The place in `lines` where the ending begins: the note that the therapist
 * stops there, or the goodbye that ended it, and all that follows. The first
 * line is how the session opened, and always stays.
 */
export function endingBegins(lines: KindOfLine[]): number {
  const lastWords = lines.findLastIndex(({ speaker }) => speaker === "patient");
  if (lastWords < 1) return Math.max(1, lines.length - 1);
  const before = lines[lastWords - 1];
  if (before?.speaker === "patient" || before?.kind === "changed") return lastWords;
  // Last words of the therapist's, and then the note that they end it early.
  const saidFirst = before?.speaker === "note" && lines[lastWords - 2]?.speaker === "therapist";
  return Math.max(1, lastWords - (saidFirst ? 2 : 1));
}
