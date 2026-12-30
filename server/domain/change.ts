/**
 * Changing a patient, also in the middle of a session: "more guarded", "angrier".
 * The profile is rewritten by the creator; what stays as it was is decided here.
 */
import { MOST_UNSAID, type PatientProfile } from "./profile.js";
import type { PatientState } from "./state-rules.js";

/** What came out stays out, as long as it is still theirs. */
export const stateAfterChange = (
  state: PatientState,
  before: PatientProfile,
  after: PatientProfile,
): PatientState => ({
  ...state,
  ideation:
    after.hidden.risk.ideationMax === before.hidden.risk.ideationMax
      ? state.ideation
      : after.hidden.risk.ideationMax,
  disclosed: state.disclosed.filter((id) => after.unsaid.some((item) => item.id === id)),
});

/**
 * In a session they stay the person who walked in: the same email, and nothing
 * they've told you is taken back. Their name, age, pronouns and work can be what
 * was asked for, and then change everywhere, not only in the profile: with
 * another name, that is also how they signed the email.
 */
export function changedInRoom(
  before: PatientProfile,
  after: PatientProfile,
  disclosed: readonly string[],
): PatientProfile {
  const said = before.unsaid.filter(({ id }) => disclosed.includes(id));
  const held = after.unsaid.filter(({ id }) => !disclosed.includes(id));
  const { name, age, pronouns, occupation } = after.intake;
  const email = renamed(before.intake.email, before.intake.name, name);
  return {
    ...after,
    intake: { ...before.intake, name, email, age, pronouns, occupation },
    unsaid: [...said, ...held].slice(0, MOST_UNSAID),
  };
}

/** The same words, with the new name wherever the old one was. */
function renamed(text: string, before: string, after: string): string {
  const [was = "", ...rest] = before.split(" ");
  const [is = "", ...now] = after.split(" ");
  const swap = (all: string, from: string, to: string) =>
    from && from !== to
      ? all.replace(
          new RegExp(`(?<!\\p{L})${from.replace(/[^\p{L}'’-]/gu, ".")}(?!\\p{L})`, "gu"),
          () => to,
        )
      : all;
  return swap(swap(text, was, is), rest.join(" "), now.join(" "));
}

/** The line it leaves in the room, so nobody later puts the difference down to what was said. */
export const changeNote = (first: string, change: string, now = first) =>
  `You changed ${first}: “${change
    .trim()
    .replace(/[.“”"]+$/g, "")
    .replace(/^[“"]+/, "")
    .slice(0, 160)}”.${now === first ? "" : ` The name is now ${now}.`}`;

/** The same, when the therapist rewrote the profile themselves. Only which parts: what they say stays in the profile. */
export const editNote = (first: string, parts: readonly string[]) =>
  `You changed ${first}’s profile: ${parts.map((part) => part.charAt(0).toLowerCase() + part.slice(1)).join(", ")}.`;
