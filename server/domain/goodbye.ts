/** Whether the therapist is saying goodbye: when a session has run over, only they can end it. */
const DAY = "(mon|tues|wednes|thurs|fri|satur|sun)day";

/** Words that end a session, said last. Not "Who could you ring before next week?", which is still talking. */
const LEAVE_TAKING = new RegExp(
  [
    String.raw`\b(good)?bye\b`,
    String.raw`\bsee you( (then|soon|tomorrow|again|next|on|at|in|${DAY})\b|\s*[.!]?$)`,
    String.raw`\btake care\b`,
    String.raw`\bgo steady\b`,
    String.raw`\bsafe (home|journey)\b`,
    String.raw`\bsame time\b`,
    String.raw`\b(until|till) (then|next|tomorrow|${DAY})\b`,
  ].join("|"),
  "i",
);
const ASKS =
  /^(and |but |so |ok(ay)?,? )?(who|what|when|where|how|which|could|would|can|will|do|does|did|are|is|have|has)\b.*\?$/i;

/** When a session has run over, only the therapist can end it: this is them doing so. */
export function saysGoodbye(text: string): boolean {
  const sentences = text.trim().split(/(?<=[.?!])\s+/);
  const last = sentences.at(-1) ?? "";
  return !ASKS.test(last) && LEAVE_TAKING.test(sentences.slice(-2).join(" "));
}
