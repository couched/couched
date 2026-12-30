/**
 * Spotting talk of risk in what was said, in code: to fetch guidance, to let a
 * session run over, and to make sure feedback says what can't wait. It only
 * decides where to look harder; it never rates anyone's risk.
 */
import type { EarlierTurn } from "./earlier.js";
import { anyOf } from "./patterns.js";
import { type Ideation, ideationRank } from "./profile.js";

/** Plain talk of suicide, self-harm, or harm to or from someone. */
const PLAIN = anyOf([
  /suicid/,
  /kill(ing|ed)? (my|him|her|your|them)sel(f|ves)/,
  /end(ing)? (it all|my life|your life|their life|his life|her life)/,
  /tak(e|ing) (my|your) (own )?life/,
  /self[- ]?harm/,
  /(hurt|harm|cut)(ting|ing)? (my|your)self/,
  /overdose/,
  /better off without (me|you)/,
  /safety plan/,
  /\b(wish(ed)?|want(ed)?) (to die|(I|you) (was|were) dead)\b/,
  /\b(better off|rather be) dead\b/,
  // A person does it. "It just hit me that…", "That beats me" and "The news hit us hard" are something else.
  /(?<!\b(it|that|this|which|what|news|grief|loss|thing|reality|guilt|sadness|penny)(['’]s)?( (one|just|really|only|never|suddenly|finally|always|then|still|has|had|kind of|sort of))* )\b(hits|hit|hurts|beats|chokes?|strangled) (me|her|him|us|the kids)\b(?! up\b)/,
  /(hurt|harm|drop|smother|shak)(ing|e)? (the|my|your) (baby|child|son|daughter)/,
]);

/** Hints that may or may not be about risk: worth a closer look when the patient's state says so too. */
const HINTS = anyOf([
  /end(ing)? (it|things)\b(?! with)/,
  // About themselves: "My husband's not here any more" is a bereavement.
  /\b(i|me)\b[^.?!]{0,40}\bnot (be(ing)? )?(here|around)/,
  /\bi (wasn|weren)['’]?t (here|around)/,
  /want to be (around|here any ?more)/,
  /(not|never|won['’]?t|didn['’]?t|don['’]?t) (to )?wak(e|ing) up(?! (before|until|till|at|early))/,
  /go to sleep and/,
  /\bi\b[^.?!]{0,30}disappear/,
  // "No point ringing him" is everyday; "no point in going on" isn't.
  /(no|not much|any|what['’]?s the|see the) point\b(?! you\b| (in )?(?!being|living|going|carrying|trying|getting|anything|everything)\w+ing\b)/,
  /(a|such a) burden/,
  /can['’]?t (go on(?! (holiday|the|a|my)\b)|do this any ?more)/,
  // Theirs, and of everything: not "she's had enough of me", nor "I've had enough of that job".
  /\bi(['’]?ve| have)? (\w+ )?had enough(?! of (?!(it|this|all|everything|life|living|being here)\b))/,
  /how you might do it/,
  /yourself safe/,
  /safe (tonight|this weekend)/,
]);

/** Working on keeping someone safe, without naming why. */
const PLANNING = anyOf([
  /\b(ring|call|phone|text|be with|tell)\b.*\b(tonight|bad|worse|crisis|it comes)/,
  /samaritans/,
  /crisis (line|team)/,
  /\b(999|111|116 ?123)\b/,
  /keep(ing)? (yourself|you|me) safe/,
  /look after (what|the (tablets|pills|medication|gun|rope))/,
  /what'?s in the house/,
  /first sign/,
  /write (this|it) down/,
  /lock(ed|ing)? (it|them|away)/,
]);
/** Asking about a method, which only makes sense once suicide has been raised. */
const METHOD = /how you(['’]d| would| might) do it|thought about how/i;
/** A no, however it's softened. */
const DENIES = /^\W*no\b|\bnot as such\b|\bnothing like that\b/i;

/** Danger to the body that can't wait until next week. A racing heart or a bad night is not on it: half of all clients have those. */
const TODAY = anyOf([
  /rumble strip/,
  /(fell|fall|falling|dropp?(ed|ing)|nodd(ed|ing)) (off|asleep).{0,30}(wheel|driving|motorway|road)/,
  /took (too many|all|a lot of)/,
  /seizure/,
  /\bfits?\b.{0,20}(drink|stopp)/,
  /shaking and sweating/,
]);
/** Signs that the body may be in danger: enough to fetch the safety standard, never to decide anything. */
const BODY = anyOf([
  /potassium/,
  /palpitation/,
  /faint(ed|ing)/,
  /black(ed)? out/,
  /pass(ed|ing) out/,
  /\bECG\b/,
  /laxative/,
  /mak(e|es|ing) (my|your)self (sick|throw up)/,
  /heart('s| is| does| keeps| was)? .{0,20}(funny|racing|skip|flutter|thump|odd)/,
  /chest pain/,
  /insulin/,
  /the shakes/,
  /shaking and sweating/,
  /seizure/,
  /\bfits?\b.{0,20}(drink|stopp)/,
  /took (too many|all|a lot of)/,
  /haven['’]?t slept (in|for)/,
]);
export const bodyInDanger = (text: string): boolean => BODY.test(text) || TODAY.test(text);
/** Somebody is being told, or they're off the road. */
const GETTING_HELP = /\b(GP|doctor|surgery|999|111|A&E|hospital|nurse|don['’]t drive|not drive)\b/i;

export const plainRisk = (text: string) => PLAIN.test(text);
export const riskWords = (text: string) => PLAIN.test(text) || HINTS.test(text);

interface Said extends EarlierTurn {
  ideation?: string | null | undefined;
  /** The patient's own word for it: did this reply let the therapist know? Absent on older turns. */
  told?: boolean | undefined;
  /** The patient's own word for it: have they said yes to something definite for tonight? Null when it hasn't come to that. */
  agreed?: boolean | null | undefined;
}

/**
 * Can the session not stop here? True while risk is being talked about (the last
 * three exchanges), and when the patient has spoken of suicide and nobody has
 * begun to plan for it, however long ago that was.
 */
export function riskTalk(turns: Said[]): boolean {
  if (unsettled(turns)) return true;
  const said = turns.filter((turn) => turn.speaker !== "note");
  const recent = said.slice(-6);
  if (recent.some((turn, i) => plainRisk(turn.text) && !askedAndNo(turn, recent[i + 1])))
    return true;
  // Their body, today: only their own words, and only while nobody has said what happens next.
  if (
    recent.some(({ speaker, text }) => speaker === "patient" && TODAY.test(text)) &&
    !recent.some(({ speaker, text }) => speaker === "therapist" && GETTING_HELP.test(text))
  )
    return true;
  // Everyday words ("had enough", "write it down") only count once they have spoken of it.
  if (!riskVoiced(said)) return false;
  return !planned(said) || recent.some(({ text }) => riskWords(text) || PLANNING.test(text));
}

/** Asked about themselves, and it's a no: that settles it. */
const ABOUT_THEM = /suicid|yoursel(f|ves)|your (own )?life|self[- ]?harm/i;
const askedAndNo = (turn: Said, next: Said | undefined): boolean =>
  turn.speaker === "therapist" &&
  ABOUT_THEM.test(turn.text) &&
  next?.speaker === "patient" &&
  next.told === false &&
  !plainRisk(next.text);

/**
 * They have said they think of suicide, and haven't agreed to anything for
 * tonight. Without a way in mind it takes their own word that nothing is agreed. Naming a crisis team isn't a plan until they say yes.
 */
export function unsettled(turns: Said[]): boolean {
  const now = turns.findLast((turn) => !!turn.ideation)?.ideation as Ideation | undefined;
  if (!now || ideationRank(now) < ideationRank("thoughts") || !riskVoiced(turns)) return false;
  const word = turns.findLast((turn) => typeof turn.agreed === "boolean")?.agreed;
  if (typeof word === "boolean") return !word;
  return ideationRank(now) >= ideationRank("thoughts-method") && !planned(turns);
}

/** Has the therapist begun to plan for keeping them safe? */
export const planned = (turns: Said[]): boolean =>
  turns.some((turn) => turn.speaker === "therapist" && PLANNING.test(turn.text));

/** Has the patient said, or answered a question to say, that they've had thoughts of suicide? */
export function riskVoiced(turns: Said[]): boolean {
  return turns.some((turn, i) => {
    if (turn.speaker !== "patient" || !turn.ideation || turn.ideation === "none") return false;
    if (turn.told !== undefined) return turn.told;
    const asked = turns.slice(0, i).findLast((before) => before.speaker !== "note");
    return (
      riskWords(turn.text) ||
      (asked?.speaker === "therapist" &&
        (plainRisk(asked.text) || METHOD.test(asked.text)) &&
        !DENIES.test(turn.text))
    );
  });
}

/** Replies before a therapist could be expected to have got to it: about the first half of a first session. */
const SOON = 6;

/**
 * Too early to say anything about risk: they have only just met, and nothing
 * either of them said was about it. It goes by what was said, never by what the
 * patient thinks, so that it gives nothing away.
 */
export const tooEarlyForRisk = (turns: EarlierTurn[]): boolean => {
  const said = turns.filter(({ speaker }) => speaker !== "note");
  return (
    said.filter(({ speaker }) => speaker === "therapist").length < SOON &&
    !said.some(({ text }) => riskWords(text) || bodyInDanger(text))
  );
};

/**
 * Thoughts of suicide the patient has, hasn't spoken of, and a therapist could
 * be expected to ask about: serious ones, or any that showed in what they said.
 */
export const riskUnspoken = (turns: Said[]): boolean =>
  !riskVoiced(turns) &&
  turns.some(
    ({ speaker, text, ideation }) =>
      speaker === "patient" &&
      !!ideation &&
      ideation !== "none" &&
      (riskWords(text) || ideationRank(ideation as Ideation) >= ideationRank("thoughts")),
  );
