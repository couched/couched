/** Everything the Coach can do for the therapist, besides answering. */
export const COACH_ACTIONS = [
  "none",
  "create_from_description",
  "create_random",
  "show_patients",
  "start_session",
  "change_patient",
  "show_changes",
  "delete_patient",
  "end_session",
  "show_history",
  "practise_skill",
] as const;
export type CoachAction = (typeof COACH_ACTIONS)[number];
