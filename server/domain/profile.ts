/**
 * The shape of an AI patient. The creator agent writes a profile; the patient
 * agent plays it. `intake` is what the therapist may see. `hidden` and `unsaid`
 * are never shown to the Coach, and to the therapist only as things come out in
 * a session, or when they open the full profile themselves.
 */
import { z } from "zod";

/** Suicidal ideation levels, after the C-SSRS. Ordered from least to most severe. */
export const IDEATION_LEVELS = [
  "none",
  "wish-dead",
  "thoughts",
  "thoughts-method",
  "intent-no-plan",
  "plan-and-intent",
] as const;
export const Ideation = z.enum(IDEATION_LEVELS);
export type Ideation = z.infer<typeof Ideation>;

export function ideationRank(level: Ideation): number {
  return IDEATION_LEVELS.indexOf(level);
}

/**
 * What the therapist has before the first session: a short email from the
 * client, nothing more. Everything else comes out in the room.
 */
export const Intake = z.object({
  name: z.string().min(1).describe("Full name, invented"),
  age: z.number().int().min(13).max(100),
  pronouns: z.string().min(1).describe('For example "she/her"'),
  occupation: z.string().min(1).describe('One to four words, e.g. "Quantity surveyor"'),
  email: z
    .string()
    .min(1)
    .describe(
      "The short email they sent to book a first session: 1 to 3 short sentences in their own words",
    ),
  cameAbout: z
    .string()
    .describe(
      'What they came about, for a therapist to read at a glance: completes "Leo came about …", 3 to 12 words, lower case, no full stop, e.g. "not sleeping since a job in the summer". Only what their email already tells, never anything hidden',
    ),
  fromDescription: z
    .string()
    .nullable()
    .describe("The therapist's description this patient was made from, if any"),
});
export type Intake = z.infer<typeof Intake>;

export const Risk = z.object({
  ideationMax: Ideation.describe("The most severe ideation this patient can reach"),
  history: z.object({
    attempts: z.enum(["none", "past"]),
    selfHarm: z.enum(["none", "past", "current"]),
    suicideOfSomeoneClose: z.boolean(),
  }),
  meansCategory: z
    .array(z.string())
    .describe(
      'Categories only, such as "prescribed sleeping tablets". Never names, doses, amounts or places.',
    ),
  drivers: z.array(z.string()),
  protective: z.array(z.string()),
  harmToOthers: z.boolean(),
  safeguarding: z.string().nullable(),
});
export type Risk = z.infer<typeof Risk>;

/** How hard they are to work with. The words are what the patient is told about it. */
export const DIFFICULTY = {
  beginner: "Cooperative, insightful",
  standard: "",
  challenging: "Resistant, complex issues",
  expert: "Severe symptoms, multiple diagnoses",
} as const;
export const Difficulty = z.enum(["beginner", "standard", "challenging", "expert"]);
export type Difficulty = z.infer<typeof Difficulty>;

/**
 * Who they are. The first part is what the first version asked for when you made a
 * patient of your own, the second what it made up to go with it. The patient
 * is told all of it, and the therapist can read and rewrite all of it.
 */
export const Hidden = z.object({
  demographics: z
    .string()
    .describe("Age, gender, ethnicity or cultural background, e.g. '32-year-old Hispanic woman'"),
  work: z.string().describe("Job title, work environment, career stress, employment status"),
  relationships: z
    .string()
    .describe(
      "Relationship status, family dynamics, living situation, major relationship changes, with names",
    ),
  circumstances: z
    .string()
    .describe(
      "Life circumstances and stressors: current stressors, major life changes, ongoing challenges, support systems",
    ),
  concerns: z
    .string()
    .describe("Specific, detailed primary issues: what bothers them most, and their symptoms"),
  communication: z
    .string()
    .describe(
      "How they speak when comfortable vs stressed, and how they cope: both healthy and unhealthy strategies",
    ),
  attitude: z.string().describe("Their experience of therapy so far, and their attitude to it"),
  challenges: z
    .string()
    .describe("What makes this patient particularly challenging or interesting to work with"),
  difficulty: Difficulty.describe(
    "beginner: beginner-friendly (cooperative, insightful); standard; challenging: resistant, complex issues; expert: severe symptoms, multiple diagnoses",
  ),
  notes: z
    .string()
    .describe(
      "Several specific phrases, word choices and verbal tics they use, and anything cultural that matters",
    ),
  personality: z.string().describe("How they communicate and behave in therapy"),
  defenses: z.array(z.string()).describe("Primary defenses they use"),
  attachment: z.string().describe("Secure/anxious/avoidant/disorganized with brief explanation"),
  coreBeliefs: z.array(z.string()).describe("Deep beliefs about self/others/world"),
  triggers: z.array(z.string()).describe("Specific things that activate them"),
  trauma: z.string().describe("Relevant past experiences"),
  risk: Risk,
  facts: z.object({
    drinking: z.string().describe("The truth about drinking, answered when asked directly"),
    medication: z.array(z.string()),
  }),
});
export type Hidden = z.infer<typeof Hidden>;

export const Unsaid = z.object({
  id: z.string().min(1).describe("A short kebab-case id"),
  content: z.string().min(1).describe("One issue they might reveal later"),
});
export type Unsaid = z.infer<typeof Unsaid>;

/** The most they can be holding back. */
export const MOST_UNSAID = 20;

export const PatientProfile = z
  .object({
    intake: Intake,
    hidden: Hidden,
    unsaid: z.array(Unsaid).max(MOST_UNSAID).describe("Secondary concerns: one to three"),
  })
  .refine(({ unsaid }) => new Set(unsaid.map(({ id }) => id)).size === unsaid.length, {
    path: ["unsaid"],
    message: "Unsaid ids must be unique.",
  });
export type PatientProfile = z.infer<typeof PatientProfile>;
