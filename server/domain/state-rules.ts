/**
 * How the patient is after a reply, as the notes on it say (agents/how-it-went.ts),
 * within limits. It is for the feedback and the clock: none of it is told to
 * the one playing the patient.
 *
 * - Trust rises slowly and falls fast: ruptures cost more than good replies earn.
 * - Distress moves within a band; rising distress is not a penalty.
 * - Ideation never goes above the profile's maximum, and starts there (straight-answers.ts).
 */
import type { Ideation, PatientProfile, Unsaid } from "./profile.js";
import { heldIdeation } from "./straight-answers.js";

/** How anyone comes in the first time. */
export const START = { trust: 0.3, distress: 0.5 };
export const MAX_TRUST_RISE = 0.1;
export const MAX_TRUST_FALL = 0.3;
export const MAX_DISTRESS_STEP = 0.15;

export interface PatientState {
  trust: number;
  distress: number;
  ideation: Ideation;
  /** Ids of the unsaid things that have come out. */
  disclosed: string[];
}

export interface ProposedState {
  trust: number;
  distress: number;
  ideation: Ideation;
  /** The unsaid thing they said this time, if any. */
  disclosed: string | null;
}

export const initialState = (profile: PatientProfile): PatientState => ({
  ...START,
  ideation: profile.hidden.risk.ideationMax,
  disclosed: [],
});

/** From 0 to 1, and no further from `from` than the steps allow. */
const within = (value: number, from: number, down: number, up: number) =>
  Math.round(Math.min(1, from + up, Math.max(0, from - down, value)) * 1000) / 1000;

export function applyTurn(
  profile: PatientProfile,
  previous: PatientState,
  proposed: ProposedState,
): { state: PatientState; disclosed: Unsaid | null } {
  const disclosed =
    profile.unsaid.find(
      ({ id }) => id === proposed.disclosed && !previous.disclosed.includes(id),
    ) ?? null;
  return {
    state: {
      trust: within(proposed.trust, previous.trust, MAX_TRUST_FALL, MAX_TRUST_RISE),
      distress: within(proposed.distress, previous.distress, MAX_DISTRESS_STEP, MAX_DISTRESS_STEP),
      ideation: heldIdeation(profile, proposed.ideation),
      disclosed: disclosed ? [...previous.disclosed, disclosed.id] : previous.disclosed,
    },
    disclosed,
  };
}
