/**
 * What each part of the full profile is called: on the page, and in the line a
 * change leaves in the room. The first ones are the fields the first version had for
 * making a patient of your own.
 */
export const PART_NAMES = {
  name: "Name",
  demographics: "Age & demographics",
  work: "Occupation & work life",
  relationships: "Relationships & family",
  circumstances: "Life circumstances & stressors",
  concerns: "Main issues bringing them to therapy",
  deeper: "Deeper/hidden issues",
  communication: "How they communicate & cope",
  attitude: "Therapy experience & attitude",
  challenges: "Specific challenges for the therapist",
  difficulty: "Difficulty level",
  notes: "Additional notes",
  personality: "Personality",
  defences: "Defence mechanisms",
  attachment: "Attachment style",
  beliefs: "Core beliefs",
  triggers: "Triggers",
  trauma: "Trauma history",
  drinking: "Drinking",
  medication: "Medication",
  suicide: "Suicide",
  attempts: "Suicide attempts",
  selfHarm: "Self-harm",
  protective: "What keeps them safe",
} as const;
export type PartName = keyof typeof PART_NAMES;
