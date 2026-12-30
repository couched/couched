/**
 * A practice scene goes on for as long as they like: every reply knows which
 * one it follows, or that it follows the scene itself. A reply that is taken
 * back stays, marked, so that the next go at the same moment can be compared
 * with it. Its place never changes, so an evaluation always finds its reply.
 */
export interface Said {
  /** The place of the reply this one goes on from. Without it, it answers the scene's last line. */
  after?: number;
  /** Taken back: no longer part of the conversation. */
  back?: true;
}

/** How far a scene goes before it's time for the next one. */
export const MOST_REPLIES = 12;

export type Placed<T> = T & { idx: number };

/** What is still there, each with its place. */
export const stillThere = <T extends Said>(replies: readonly T[]): Placed<T>[] =>
  replies.map((reply, idx) => ({ ...reply, idx })).filter((reply) => !reply.back);

/** The replies that lead up to a place, itself included, oldest first. */
export function leadingTo<T extends Said>(
  replies: readonly T[],
  place: number | undefined,
): Placed<T>[] {
  const path: Placed<T>[] = [];
  let at = place;
  while (at !== undefined) {
    const reply = replies[at];
    if (!reply) break;
    path.unshift({ ...reply, idx: at });
    // Only ever backwards, so a wrong number can't go round for ever.
    at = reply.after !== undefined && reply.after < at ? reply.after : undefined;
  }
  return path;
}

/** Every other go at the same moment, taken back or not. */
export const triedAt = <T extends Said>(replies: readonly T[], after: number | undefined): T[] =>
  replies.filter((reply) => reply.after === after);

/** Takes a reply back, and everything said after it. */
export const withoutFrom = <T extends Said>(replies: readonly T[], place: number): T[] =>
  replies.map((reply, idx) => (idx >= place ? { ...reply, back: true as const } : reply));
