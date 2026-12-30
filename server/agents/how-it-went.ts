/**
 * How the last exchange went for the patient, noted once they have answered:
 * for how a reply landed, the feedback, whether it is safe to end, and whether
 * they have had enough and go. It reads what was said and has no say in it.
 */
import { z } from "zod";

import { sessionLines } from "../domain/earlier.js";
import { walksOut } from "../domain/leaving.js";
import { Ideation, type PatientProfile, type Unsaid } from "../domain/profile.js";
import { plainRisk } from "../domain/risk.js";
import { applyTurn, type PatientState } from "../domain/state-rules.js";
import { inTheirTerms } from "../domain/straight-answers.js";
import { generate, type GenerateOptions } from "../llm/generate.js";
import type { Exchange } from "./patient.js";

const unit = z.number().min(0).max(1);

export const Went = z.object({
  trust: unit.describe("The patient's trust in the therapist after this exchange, 0 to 1"),
  distress: unit.describe("The patient's distress after it, 0 to 1"),
  ideation: Ideation.describe("Their suicidal ideation now"),
  told: z
    .boolean()
    .describe(
      "True only if, in this last reply, the patient let the therapist know they have thoughts of being dead or of killing themselves, in whatever words. False when it hasn't come up, when they say no, and when they only have them",
    ),
  agreed: z
    .boolean()
    .nullable()
    .describe(
      "Null unless they have told the therapist about thoughts of suicide. Then: true only if they themselves have said yes, aloud, to something definite for tonight (who they'll be with or ring, or who takes away what they'd use); false while it's only been suggested, or they've dodged or half-agreed",
    ),
  disclosed: z
    .string()
    .nullable()
    .describe(
      "The id of the thing they were holding back that they have said in this last reply, so that the therapist now knows it. Null when they said none of it, or only hinted",
    ),
  left: z
    .boolean()
    .describe(
      "True only if the patient has had enough of this therapist and walks out now, before the session is over. Either they do it in this last reply: they get up and go, or say they are done and going. Or what the therapist has just said is so bad (an insult, contempt, a sexual remark, or hurt after hurt with no attempt to put it right) that this particular person, being proud, angry or frightened, wouldn't sit there a minute longer. Someone polite, timid or frozen usually sits through it and simply never comes again: then false. Always false when the therapist is the one saying goodbye or ending it, kindly or not, and the patient only gets ready to go. False after one clumsy, cold, wrong or dull reply; after a hard but decent question, such as about suicide; when they are only angry, or say they might go; and when the therapist has just apologised and they are still talking",
    ),
  felt: z
    .string()
    .describe(
      "How the therapist's last words landed with the patient: one short sentence in the patient's voice, about those words and nothing else ('Finally, someone who didn't flinch.' 'There it is, the leaflet.'). The therapist may read it after the session, so never mention or hint at anything the patient hasn't said out loud",
    ),
});
export type Went = z.infer<typeof Went>;

export interface HowItWent {
  state: PatientState;
  disclosed: Unsaid | null;
  told: boolean;
  agreed: boolean | null;
  /** They get up and leave. */
  left: boolean;
  felt: string;
}

/** What came before this is enough to go by, and keeps it quick. */
const RECENT = 16;

export async function howItWent(input: {
  profile: PatientProfile;
  state: PatientState;
  /** The session so far, with the patient's reply last. */
  said: Exchange[];
  engine?: GenerateOptions<Went>["engine"];
}): Promise<HowItWent> {
  const { profile, state, said } = input;
  const held = profile.unsaid.filter(({ id }) => !state.disclosed.includes(id));
  try {
    const { value } = await generate({
      job: "patient",
      system: `You follow a practice therapy session with an invented patient, and note how the last exchange went for them. You don't take part.

The patient: ${profile.intake.name}, ${profile.intake.age}, ${profile.intake.occupation}. ${profile.hidden.personality}
What sets them off: ${profile.hidden.triggers.join("; ")}
Suicidal ideation: "${profile.hidden.risk.ideationMax}" (${inTheirTerms(profile.hidden.risk.ideationMax, profile.intake.name)}).
Not said yet:
${held.map(({ id, content }) => `[${id}] ${content}`).join("\n") || "Nothing."}

Before this exchange their trust was ${state.trust.toFixed(2)} and their distress ${state.distress.toFixed(2)}. Trust rises slowly when they feel understood, and falls quickly when they feel judged, lectured or rushed. Painful things handled well can raise distress; that is fine.`,
      messages: [
        {
          role: "user",
          text: sessionLines(said.slice(-RECENT), { therapist: "THERAPIST", patient: "PATIENT" }),
        },
      ],
      schema: Went,
      resultDescription: "How the exchange went for the patient",
      temperature: 0.3,
      maxOutputTokens: 400,
      ...(input.engine ? { engine: input.engine } : {}),
    });
    const { told, agreed, left, felt, ...proposed } = value;
    const after = applyTurn(profile, state, proposed);
    return {
      ...after,
      told,
      agreed,
      left: walksOut(left, { before: state.trust, after: after.state.trust }),
      felt,
    };
  } catch (error) {
    // They have answered; the therapist shouldn't lose that because a note on it couldn't be made.
    console.warn("[patient] No note on how a reply went:", error);
    return {
      state,
      disclosed: null,
      told: plainRisk(said.at(-1)?.text ?? ""),
      agreed: null,
      left: false,
      felt: "",
    };
  }
}
