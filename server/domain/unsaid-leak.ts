/**
 * Does a note about the patient give away something they are still holding
 * back? Checked on word stems, and warily: leaving a sentence out costs little.
 */
import type { PatientProfile, Unsaid } from "./profile.js";

const COMMON = new Set(
  `
    about after again against always another anyone anything because before being
    believes better cannot could didnt doesnt doing enough even ever every everyone
    everything feels felt first going hasnt havent herself himself inside knows least
    making might moment myself never nobody nothing other people person really right
    secretly should since someone something still talking telling themselves therapist
    thing things think thinks those though thought today together trying under until
    wants wasnt werent while without wonder words would wouldnt years
  `
    .trim()
    .split(/\s+/),
);

const stems = (text: string) =>
  new Set(
    (
      text
        .toLowerCase()
        // "Michael's" is Michael.
        .replace(/['’]s\b/g, "")
        .replace(/['’]/g, "")
        .match(/\p{L}{5,}/gu) ?? []
    )
      .filter((word) => !COMMON.has(word))
      .map((word) => word.slice(0, Math.max(5, word.length - 2))),
  );

/** True when `text` uses a telling word from something unsaid that nobody has said aloud yet. */
export function mentionsUnsaid(
  text: string,
  held: Pick<Unsaid, "content">[],
  saidAloud: string,
): boolean {
  const spoken = stems(saidAloud);
  const here = stems(text);
  return held.some(({ content }) =>
    [...stems(content)].some((word) => here.has(word) && !spoken.has(word)),
  );
}

/** What isn't a secret about a patient: the email the therapist has read, and who is in their life. */
export const freeToSay = ({ intake, hidden }: Pick<PatientProfile, "intake" | "hidden">): string =>
  [intake.occupation, intake.email, intake.cameAbout, hidden.relationships].join(" ");
