/**
 * Patients who have had enough: they can get up and go in the middle, or not
 * come to the next session. A model reads whether they would; these rules say
 * when it is believed, and when it is worth asking at all.
 */
import { laterBy } from "./calendar.js";

/** Nobody walks out on someone who has just won some of their trust back. */
export const walksOut = (would: boolean, trust: { before: number; after: number }): boolean =>
  would && trust.after <= trust.before;

export interface HowItEnded {
  walkedOut: boolean;
  /** The therapist ended it long before time. */
  cutShort: boolean;
  trust: { cameIn: number; now: number };
}

/** Trust moves a little in any session. Less than this isn't harm. */
const HARM = 0.1;

/** After a session that ran its course and did no harm they always come back. */
export const mayNotReturn = ({ walkedOut, cutShort, trust }: HowItEnded): boolean =>
  walkedOut || trust.cameIn - trust.now >= HARM || cutShort;

export const walkedOutNote = (first: string): string => `${first} gets up and leaves.`;

/** Where the next session would have been. */
export const didntComeNote = (first: string, weeks: number): string => {
  const later = laterBy(weeks);
  return `${later.charAt(0).toUpperCase()}${later.slice(1)}. ${first} doesn’t come, and has stopped therapy.`;
};
