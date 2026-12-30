/**
 * What happened to them since the last session, written as the next one starts:
 * facts of their life, like their work or their family. Whether they bring it up,
 * and how, is up to them. The therapist finds out by asking.
 */
import { z } from "zod";

import { laterBy } from "../domain/calendar.js";
import { type EarlierSession, earlierTranscripts, type LivedWeek } from "../domain/earlier.js";
import type { PatientProfile } from "../domain/profile.js";
import type { KindOfWeek } from "../domain/week.js";
import { generate, type GenerateOptions } from "../llm/generate.js";

const Week = z.object({
  happened: z.string().trim().min(1).max(1200).describe("One to three short plain sentences"),
});

/** Nothing when nobody could be asked: then they come in as they did before there were weeks. */
export async function weekBetween(input: {
  profile: PatientProfile;
  earlier: EarlierSession[];
  /** What happened before the earlier sessions. */
  lived: LivedWeek[];
  /** Until this session. */
  weeks: number;
  kind: KindOfWeek;
  engine?: GenerateOptions<z.infer<typeof Week>>["engine"];
}): Promise<string | null> {
  const { fromDescription: _, ...intake } = input.profile.intake;
  const { hidden, unsaid } = input.profile;
  const before = input.lived.map(({ number, happened }) => `Before session ${number}: ${happened}`);
  try {
    const { value } = await generate({
      job: "patient",
      system: `You write what happened in the life of an invented therapy patient between two sessions. The next session is ${laterBy(input.weeks)}.

Write plain facts, the way a friend would sum it up: what they did, what somebody said, what came of it. Concrete and small, out of the life they already have: their own work, people and habits. No insight, no symbols, no explaining what it means or how it ties in with therapy.
Leave out who it is about, with no name and no "he", "she" or "they" for them: "Replaced the hinge on Saturday. Told Anita it was nothing."
If the therapist gave them something to do, or they said themselves that they would try something, say what became of it. If not, don't mention any task and don't make one up.
What was already going on goes on, unless something changed it.
Never a suicide attempt, a suicide or new self-harm, and nothing that contradicts who they are or what they said.`,
      messages: [
        {
          role: "user",
          text: `# The patient\n${JSON.stringify({ intake, hidden, unsaid: unsaid.map(({ content }) => content) }, null, 1)}\n\n# The sessions so far\n${earlierTranscripts(input.earlier, { therapist: "THERAPIST", patient: "PATIENT" })}\n\n${before.length ? `# What happened between them\n${before.join("\n")}\n\n` : ""}This time was ${input.kind.week}.\nIf there was something to do: ${input.kind.task}.`,
        },
      ],
      schema: Week,
      resultDescription: "What happened since the last session",
      temperature: 1,
      maxOutputTokens: 300,
      ...(input.engine ? { engine: input.engine } : {}),
    });
    return value.happened;
  } catch (error) {
    console.warn("[patient] Not known how their week was, so they come in without one:", error);
    return null;
  }
}
