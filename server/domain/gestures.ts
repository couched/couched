/**
 * What a patient does while they talk is written into the reply between
 * asterisks: "*looks at the floor* It's fine."
 */
const GESTURE = /\*([^*\n]+)\*/g;

/** An asterisk without its partner is a slip, and would show on the page. */
export const evenAsterisks = (reply: string): string =>
  (reply.match(/\*/g)?.length ?? 0) % 2 ? reply.replaceAll("*", "") : reply;

/**
 * "How are *you*, though?" leans on a word; it isn't something they do. What
 * they do in one word is a verb ("*nods*") or a silence.
 */
export const withoutEmphasis = (reply: string): string =>
  reply.replace(/(?<=[a-z,;] )\*([\w'’]+)\*(?=[\s,.!?;]|$)/gi, (whole, word: string) =>
    /s$|^(?:pause|silence|beat|sigh)$/i.test(word) ? whole : word,
  );

const SEEN_AS = {
  she: { my: "her", me: "her", mine: "hers", myself: "herself" },
  he: { my: "his", me: "him", mine: "his", myself: "himself" },
  they: { my: "their", me: "them", mine: "theirs", myself: "themselves" },
};
const seenAs = (pronouns: string) => {
  const first = /^\s*(she|he)\b/i.exec(pronouns)?.[1]?.toLowerCase();
  return SEEN_AS[first === "she" || first === "he" ? first : "they"];
};

/** From "I" to the end, with the "and" or "so" that led up to it. */
const FROM_I = /[,;]?\s*(?:\b(?:and|so|but|then|as|while|until|because)\s+)*\bI\b.*$/;

/**
 * What they do is written the way the therapist sees it: "picks at her cuff",
 * not "my cuff". Words in quotes are what they mouth or mutter, and stay.
 */
export const seenFromOutside = (reply: string, pronouns: string): string => {
  const words = seenAs(pronouns);
  return reply
    .replace(GESTURE, (whole, gesture: string) => {
      if (/["“”]/.test(gesture)) return whole;
      const seen = gesture.replace(FROM_I, "").replace(/\b(?:myself|mine|my|me)\b/gi, (word) => {
        const theirs = words[word.toLowerCase() as keyof typeof words];
        return word.startsWith("M") ? theirs.charAt(0).toUpperCase() + theirs.slice(1) : theirs;
      });
      return seen.trim() ? `*${seen}*` : "";
    })
    .replace(/[ \t]{2,}/g, " ")
    .trim();
};
