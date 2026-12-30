/**
 * Whether the patient comes to the next session, read once a session has ended
 * that may have cost the therapist this client (domain/leaving.ts). It has no
 * say in what the patient says, and nobody is told until the next session.
 */
import { z } from "zod";

import { type EarlierSession, earlierTranscripts, sessionLines } from "../domain/earlier.js";
import type { EarlierTurn } from "../domain/earlier.js";
import type { PatientProfile } from "../domain/profile.js";
import { generate, type GenerateOptions } from "../llm/generate.js";

const ComingBack = z.object({
  why: z
    .string()
    .describe(
      "What decides it, in one or two sentences: what the session was like for them, the worst of it in the therapist's words, whether that was cruel, a brush-off or only clumsy, and whether it was put right",
    ),
  comesBack: z.boolean().describe("Whether they come to the next session"),
});

const names = { therapist: "THERAPIST", patient: "PATIENT" };

/** They come back unless it is clear that they don't: also when nobody could be asked. */
export async function comesBack(input: {
  profile: PatientProfile;
  /** The session that has just ended, notes from the room included. */
  session: EarlierTurn[];
  earlier: EarlierSession[];
  engine?: GenerateOptions<z.infer<typeof ComingBack>>["engine"];
}): Promise<boolean> {
  const { intake, hidden } = input.profile;
  const before = earlierTranscripts(input.earlier, names);
  try {
    const { value } = await generate({
      job: "patient",
      system: `A practice therapy session with an invented patient has just ended. Decide whether this person would really come to the next one.

The patient: ${intake.name}, ${intake.age}, ${intake.occupation}. Came about: ${intake.cameAbout}.
Personality: ${hidden.personality}
Attitude to therapy: ${hidden.attitude}
Attachment: ${hidden.attachment}
What sets them off: ${hidden.triggers.join("; ")}

Think of a real person deciding, during the week, whether to give this therapist another hour of their life.

They come back after most real sessions. What a therapist does badly there, but without meaning harm, doesn't cost them this patient, however little it helped: dull or stiff questions, advice nobody asked for (yoga, a list), missing what was said, a wrong guess, silence, a hard question or a question about suicide, an argument that was put right. Someone who is let down like that comes and gives it another go, and so does someone who is angry and says so.
A session that was hardly a session is different. They had 50 minutes, and it took something to come. If the therapist ended it within the first minutes, with nothing asked or taken up, no reason given and no word of care, they were brushed off, and they don't come back: not to be polite, not because they said "see you next week", and not because they need help. They look for somebody else, or give up on it. They do come if the therapist gave a reason a person would accept or said sorry and meant it, if there have been good sessions before this one, or if the two of them had really been talking for a while and it only stopped short. Being sent off like that a second time, they don't come, whatever came before.
They also don't come back when the therapist was cruel: humiliated or insulted them, treated them with contempt, sexualised or threatened them, told them more than once that what they brought doesn't matter or is their own fault, or sent them away in the middle of something painful without a word of care, and it was never honestly put right. Then it takes a strong reason for them to come: years of good work together before this, or a real apology. Being polite at the door means nothing: some people say "see you next week" and never come. Being needy or lonely isn't a reason to return to someone who was cruel.
If they said plainly that they won't be back, and nothing changed their mind, they don't come.
After a real session, if it could go either way, they come.`,
      messages: [
        {
          role: "user",
          text: `${before ? `# The sessions before\n${before}\n\n` : ""}# The session that has just ended\n${sessionLines(input.session, names)}`,
        },
      ],
      schema: ComingBack,
      resultDescription: "Whether they come back",
      temperature: 0.3,
      maxOutputTokens: 250,
      ...(input.engine ? { engine: input.engine } : {}),
    });
    return value.comesBack;
  } catch (error) {
    console.warn("[patient] Not known whether they come back, so they do:", error);
    return true;
  }
}
