/**
 * The age, the pronouns and the job are shown on their own and told to every
 * AI, but a therapist writes them in a sentence: "a twenty-one-year-old who
 * used to sell cars". This reads them from it. What the therapist wrote is kept
 * as it is; only these three follow.
 */
import { z } from "zod";

import type { ProfileFacts } from "../domain/profile-parts.js";
import type { Intake } from "../domain/profile.js";
import { generate, type GenerateOptions } from "../llm/generate.js";

const Facts = z.object({
  age: z
    .number()
    .int()
    .nullable()
    .describe(
      "In years, 13 to 100. A single number also when it's given loosely (late thirties: 38)",
    ),
  pronouns: z.string().nullable().describe('For example "she/her"'),
  occupation: z.string().nullable().describe('One to four words, e.g. "Unemployed car salesman"'),
});

/** Someone is waiting for Save. */
const PATIENCE_MS = 15_000;

export async function readFacts(
  written: { demographics: string; work: string },
  now: Pick<Intake, "age" | "pronouns" | "occupation">,
  engine?: GenerateOptions<unknown>["engine"],
): Promise<ProfileFacts> {
  const { value } = await generate({
    job: "creator",
    system: `A therapist rewrote the profile of an invented patient. Read three facts from what it says now: their age, their pronouns and their job. Numbers may be written as words, in any language, and there may be typing mistakes. Other people may be mentioned: only the patient counts. Null for anything the text doesn't tell. If the job it had still fits the text, give it back exactly as it was.`,
    messages: [
      {
        role: "user",
        text: `It had: ${now.age}, ${now.pronouns}, ${now.occupation}\n\nAge & demographics: ${written.demographics || "(nothing)"}\nOccupation & work life: ${written.work || "(nothing)"}`,
      },
    ],
    schema: Facts,
    resultDescription: "The facts their profile gives.",
    temperature: 0,
    maxOutputTokens: 200,
    signal: AbortSignal.timeout(PATIENCE_MS),
    ...(engine ? { engine } : {}),
  });
  const { age, pronouns, occupation } = value;
  return {
    ...(age !== null && age >= 13 && age <= 100 ? { age } : {}),
    ...(pronouns?.trim() ? { pronouns: pronouns.trim() } : {}),
    ...(occupation?.trim() ? { occupation: occupation.trim().slice(0, 60) } : {}),
  };
}
