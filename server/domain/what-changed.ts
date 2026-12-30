/**
 * What is different about a patient after a change, worked out by comparing who
 * they were with who they are. Nobody has to remember or guess it, so it is
 * exact: sentence by sentence, what went, what came and what stayed around it.
 */
import { diff, type DiffLine } from "./diff.js";
import { otherRisk, profileParts } from "./profile-parts.js";
import type { PatientProfile } from "./profile.js";

export interface Difference {
  /** A part of the full profile, or one of what is shown about them on its own. */
  part: string;
  lines: DiffLine[];
}

export function whatChanged(before: PatientProfile, after: PatientProfile): Difference[] {
  const [was, is] = [everything(before), everything(after)];
  return Object.keys(is).flatMap((part) => {
    const [old, now] = [was[part] ?? [], is[part] ?? []];
    // The same things in another order are no change.
    const same = old.every((line) => now.includes(line)) && now.every((line) => old.includes(line));
    return same ? [] : [{ part, lines: diff(old, now) }];
  });
}

/** Every part as the lines it is made of. */
function everything(profile: PatientProfile): Record<string, string[]> {
  const { age, pronouns, occupation, cameAbout, email } = profile.intake;
  // Nothing counts as told here: a change to it is a change all the same.
  const parts = Object.entries(profileParts(profile, [])).map(([part, value]) => [
    part,
    Array.isArray(value) ? value : sentences(value),
  ]);
  return {
    age: [String(age)],
    pronouns: [pronouns],
    occupation: [occupation],
    cameAbout: sentences(cameAbout),
    email: sentences(email),
    ...(Object.fromEntries(parts) as Record<string, string[]>),
    otherRisk: otherRisk(profile),
  };
}

const sentences = (text: string) =>
  text
    .split(/(?<=[.!?…]["”’')]?)\s+(?!\p{Ll})/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
