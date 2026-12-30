/**
 * Whether what was typed is a plain yes or no to "Delete Dominic Varga?". It
 * can't be undone, so a yes has to be nothing but a yes: any word that isn't
 * expected ("yes but wait", "delete Ryan", "are you sure?") makes it neither,
 * and one word of no is enough to keep them.
 */
const YES = words(
  "yes yeah yea yep yup yess ye ya aye y ok okay sure confirm confirmed absolutely definitely do go delete remove",
);
const NO = words("no nope nah n not don't dont never keep cancel stop leave");
/** Says nothing either way. */
const BESIDE = words(
  "please pls plz it that him her them this one patient ahead on for now just thanks thank you i'm im am i sorry mind and all their his sessions feedback too everything of course",
);

export function yesOrNo(said: string, name: string): "yes" | "no" | null {
  if (said.includes("?")) return null;
  const typed = [...words(said)];
  if (typed.some((word) => NO.has(word)))
    return typed.every((word) => known(word, name)) ? "no" : null;
  return typed.some((word) => YES.has(word)) && typed.every((word) => known(word, name))
    ? "yes"
    : null;
}

const known = (word: string, name: string) =>
  YES.has(word) || NO.has(word) || BESIDE.has(word) || words(name).has(word);

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replaceAll("’", "'")
      .split(/[^\p{L}\p{M}\p{N}']+/u)
      .filter(Boolean),
  );
}
