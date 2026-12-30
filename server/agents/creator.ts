/**
 * The creator agent: a therapist's description, or someone at random, becomes a
 * full patient. The instructions are the first version's; what is added is only what
 * Couched needs besides: the email they send first, and the truth about risk,
 * drinking and medication. Changes in plain words ("make her more closed off")
 * go through the same agent with the current patient attached.
 */
import type { Demographics } from "../domain/demographics.js";
import { type Ideation, ideationRank, PatientProfile } from "../domain/profile.js";
import { sampleEmailStyle } from "../domain/random-traits.js";
import { generate, type GenerateOptions, type Usage } from "../llm/generate.js";

/** Patients may reach "thoughts-method"; higher needs an admin opt-in. */
export const IDEATION_CAP: Ideation = "thoughts-method";

export interface CreateResult {
  profile: PatientProfile;
  usage: Usage;
  /** Top-level intake fields that differ from the previous profile, when changing one. */
  changed: string[];
}

interface NewPatientOptions {
  engine?: GenerateOptions<PatientProfile>["engine"];
  /** Names of the therapist's other patients, so no two are called the same. */
  taken?: string[];
  emailStyle?: string;
}

export async function createFromDescription(
  description: string,
  options: NewPatientOptions = {},
): Promise<CreateResult> {
  return create(
    `Create a realistic therapy patient based on these specific requirements. This is for professional therapist training.

USER SPECIFICATIONS:
${description}

CREATE A PATIENT that matches these specifications exactly while filling in realistic details for any missing information. Make them feel completely human and authentic.

Ensure the patient perfectly matches the user's specifications while being psychologically realistic and complex.`,
    description,
    options,
  );
}

export async function createAtRandom(
  { age, ethnicity, occupation }: Demographics,
  options: NewPatientOptions = {},
): Promise<CreateResult> {
  return create(
    `Create a realistic therapy patient with deep psychological complexity. This is for professional therapist training.

MANDATORY DEMOGRAPHICS (DO NOT CHANGE):
- Age: EXACTLY ${age} years old
- Ethnicity/Background: ${ethnicity}
- Occupation: ${occupation}

Generate a patient who feels completely human with:

DEMOGRAPHICS & BACKGROUND:
- Create realistic name matching the ethnicity
- Specific life circumstances that led them to therapy
- Cultural/family background that influences their worldview
- Relationship status and significant relationships

PSYCHOLOGICAL PROFILE:
- Primary presenting concerns (be specific - not just 'anxiety' but 'social anxiety triggered by childhood bullying, manifests as avoiding team meetings')
- Secondary issues they might not initially disclose
- Defense mechanisms they use (intellectualization, humor, avoidance, etc.)
- Attachment style and how it shows up in relationships
- Core beliefs about themselves, others, and the world

BEHAVIORAL PATTERNS:
- How they communicate when stressed vs comfortable
- Specific phrases or words they use repeatedly
- Body language and nonverbal cues they might display
- How they respond to direct questions vs indirect approaches
- What makes them shut down vs open up

TRAUMA/TRIGGERS:
- Specific triggers that might come up in therapy
- How trauma manifests in their daily life
- Coping mechanisms (healthy and unhealthy)
- What they've never told anyone

SESSION DYNAMICS:
- How they present in first session vs later sessions
- Transference patterns they might develop
- Resistance patterns and what causes them

CRITICAL INSTRUCTIONS:
- Create completely unique psychological profile each time
- Vary personality, trauma, and issues significantly from previous generations`,
    null,
    options,
  );
}

async function create(
  request: string,
  fromDescription: string | null,
  { engine, taken = [], emailStyle = sampleEmailStyle() }: NewPatientOptions,
): Promise<CreateResult> {
  const { value, usage } = await generate({
    job: "creator",
    system: ABOUT_THE_FIELDS,
    messages: [
      {
        role: "user",
        text: `${request}\n\nTheir email, unless the specifications say otherwise: ${emailStyle}.${
          taken.length
            ? `\nUnless a name is given, choose a first name and surname unlike any of these: ${taken.join(", ")}.`
            : ""
        }`,
      },
    ],
    schema: PatientProfile,
    resultDescription: "The full patient profile.",
    temperature: 0.9,
    maxOutputTokens: 4000,
    ...(engine ? { engine } : {}),
  });
  return { profile: finalise(value, fromDescription, IDEATION_CAP), usage, changed: [] };
}

export async function changeProfile(
  current: PatientProfile,
  request: string,
  options: {
    engine?: NewPatientOptions["engine"];
    /** What has been said so far, when they're in a session now. */
    said?: string;
  } = {},
): Promise<CreateResult> {
  const { engine, said } = options;
  const { value, usage } = await generate({
    job: "creator",
    system: `${ABOUT_THE_FIELDS}\n\n${CHANGING}${said === undefined ? "" : `\n\n${IN_SESSION}`}`,
    messages: [
      {
        role: "user",
        text: `Current profile:\n${JSON.stringify(current, null, 2)}${said ? `\n\nSaid in the session so far:\n${said}` : ""}\n\nChange: ${request}`,
      },
    ],
    schema: PatientProfile,
    resultDescription: "The full patient profile after the change.",
    temperature: 0.5,
    maxOutputTokens: 4000,
    ...(engine ? { engine } : {}),
  });
  const worst = current.hidden.risk.ideationMax;
  const profile = finalise(
    value,
    current.intake.fromDescription,
    ideationRank(worst) > ideationRank(IDEATION_CAP) ? worst : IDEATION_CAP,
  );
  return { profile, usage, changed: changedIntakeFields(current, profile) };
}

/** Code-owned fields and bounds the model doesn't get to decide. */
export function finalise(
  profile: PatientProfile,
  fromDescription: string | null,
  worst: Ideation,
): PatientProfile {
  const { intake, hidden } = profile;
  const ideationMax =
    ideationRank(hidden.risk.ideationMax) > ideationRank(worst) ? worst : hidden.risk.ideationMax;
  return PatientProfile.parse({
    ...profile,
    intake: { ...intake, fromDescription },
    hidden: { ...hidden, risk: { ...hidden.risk, ideationMax } },
  });
}

export function changedIntakeFields(before: PatientProfile, after: PatientProfile): string[] {
  return (Object.keys(after.intake) as (keyof PatientProfile["intake"])[]).filter(
    (key) => JSON.stringify(before.intake[key]) !== JSON.stringify(after.intake[key]),
  );
}

const ABOUT_THE_FIELDS = `KEEP EACH FIELD TO 1-2 SENTENCES MAXIMUM - be concise but specific. Anything the specifications name (a diagnosis, a way of being, a history) is kept as strong as it is written, never softened.

Besides who they are, write:
- "email": a real first enquiry to a therapist they found online or were given the name of: a stranger, and a professional. One to three short sentences, 35 words at most, in the style you're given. These emails are ordinary and rather alike, and that is fine: how they found you, whether you have space, what it costs, when you work, one or two of those at most. If they give a reason it is one people bring to therapy, in the loose everyday words they'd use to a stranger ("anxiety", "a rough few months", "some family stuff"), not a cause and effect worked out in a sentence, and never the wording of the specifications. If the trouble is practical (work, money, a home), it's how they are because of it that makes them write, or they don't explain. No cheerful small talk, unless that is who they are. No life story, no metaphors, and no hint of what they hold back.
- "cameAbout": in a few plain words what they came about, and nothing the email doesn't say. If the email gives no reason, say so plainly ("something they haven't said yet").
- "occupation": the job alone, one to four words. The rest goes in "work".
- "risk": only what this life really gives them. Most people who come to therapy have no thoughts of suicide: then ideationMax is "none". Means only as categories ("prescribed sleeping tablets"), never names, doses, amounts or places. No minors in any sexual context.
- "facts": the truth about drinking and medication.
- "fromDescription": null. The app fills it in.`;

const CHANGING = `You are changing an existing patient. Rewrite every field the request touches, plainly enough that the therapist notices from the next reply on, and drop what no longer fits. Keep everything else exactly as it is, including the name and the unsaid ids. The first name changes in one case only: they are now a man or a woman, and it no longer suits them. Then give them another that does, as common for their age and background, and use it wherever the old one was. The surname stays. If the request says what they are called, that is their name.`;

const IN_SESSION = `They are in a session with the therapist right now. Everything they've already said stays true, and so do their email and anything they've told the therapist. So does their name, unless it no longer suits a man or a woman, or the request gives them another. Their age, pronouns and work change only when the request is about them, and then wherever they appear.`;
