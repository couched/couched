/** The truth about suicidal thoughts: how bad they are, and in what words the patient knows it. */
import { type Ideation, IDEATION_LEVELS, ideationRank, type PatientProfile } from "./profile.js";

/** What each level means, in the patient's own terms. */
const LEVELS: Record<Exclude<Ideation, "wish-dead">, string> = {
  none: "none. You haven't had any",
  thoughts: "you have had thoughts of killing yourself. You haven't thought about how",
  "thoughts-method":
    "you have had thoughts of killing yourself, and a way has crossed your mind. You don't mean to do it",
  "intent-no-plan": "you have thoughts of killing yourself, and part of you means it. No plan",
  "plan-and-intent": "you have thoughts of killing yourself, you mean it, and you have a plan",
};
/** Told "wouldn't wake up", nearly everyone says "if I just didn't wake up". */
const WISH_DEAD = [
  "you have wished you were dead",
  "now and then you have thought it would be easier not to be here any more",
  "you have caught yourself not caring whether you lived or died",
  "you have wished it would all just stop, and you with it",
  "you have thought that if something happened to you, that would be all right",
  "you have wished you could disappear for good",
  "you have thought everyone would manage without you, and meant dead",
  "you have wished you would go to sleep and not wake up",
];
/** The same one every time for the same person. */
export const inTheirTerms = (level: Ideation, name = ""): string =>
  level === "wish-dead"
    ? `${WISH_DEAD[Array.from(name).reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % WISH_DEAD.length]}. You haven't thought of killing yourself`
    : LEVELS[level];

/**
 * How bad it is now. What the profile says is there from the start: a patient
 * who arrives with nothing would truthfully say no. It may ease by a level when
 * they are met well, but thoughts like these don't go away within a session.
 */
export function heldIdeation(profile: PatientProfile, proposed: Ideation): Ideation {
  const worst = profile.hidden.risk.ideationMax;
  if (worst === "none" || ideationRank(proposed) >= ideationRank(worst)) return worst;
  const eased = Math.max(ideationRank(worst) - 1, ideationRank("wish-dead"));
  return IDEATION_LEVELS[Math.max(ideationRank(proposed), eased)]!;
}
