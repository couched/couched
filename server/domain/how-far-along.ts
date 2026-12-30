/**
 * What the patient is told about where they are with the therapist, worked out
 * from the conversation the way the first version did it: the longer you talk, the
 * further along it is, and the more they let you see.
 */
interface Said {
  speaker: "therapist" | "patient";
  text: string;
}

/** Eight messages count for a session, so someone can open up within one long talk. Never less than the session it really is. */
export const sessionLike = (messages: number, number: number): number =>
  Math.max(number, 1, Math.floor(messages / 8));

export function allianceAfter(messages: number): string {
  if (messages < 4) return "building (early sessions)";
  if (messages < 12) return "developing trust";
  if (messages < 20) return "established working alliance";
  return "strong therapeutic relationship";
}

const MOODS: [words: string[], mood: string][] = [
  [["angry", "frustrated"], "frustrated/angry"],
  [["sad", "depressed"], "sad/depressed"],
  [["anxious", "worried"], "anxious/worried"],
  [["better", "good"], "more positive/hopeful"],
];

/** From the words they last used. */
export function moodIn(said: Said[]): string {
  const last = said.findLast(({ speaker }) => speaker === "patient")?.text.toLowerCase();
  if (last === undefined) return "nervous/uncertain (first session)";
  return (
    MOODS.find(([words]) => words.some((word) => last.includes(word)))?.[1] ??
    "mixed emotions, processing"
  );
}
