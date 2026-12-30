/**
 * The therapist stepping out of the role-play to say they are not OK
 * themselves. Such a message must never reach the patient or be rated: the
 * Coach answers instead, as itself, with where to get help.
 *
 * A pattern catches first-person distress cheaply; only then does a model
 * decide whether it is the therapist speaking for themselves or a line meant
 * for the patient ("You said you want to die. Can you tell me more?").
 */
import { z } from "zod";

import { anyOf } from "../domain/patterns.js";
import { generate, GenerateError, type GenerateOptions } from "../llm/generate.js";
import { LimitError } from "../usage/meter.js";

const FIRST_PERSON_DISTRESS = anyOf(
  [
    /this is (really )?me/,
    /not (as )?the therapist/,
    /out of (the )?role/,
    /i(?:'m| am) (really )?(not ok(ay)?|struggling|not safe|in crisis)/,
    /i (want|wanna) to die/,
    /i don'?t want to (be here|live|go on|be alive)/,
    /(kill|hurt|harm) myself/,
    /end(ing)? my (own )?life/,
    /i can'?t (go on|cope|do this any ?more)/,
    /i(?:'ve| have) (got|taken) (the )?(pills|tablets)/,
  ],
  { within: (any) => String.raw`\b(${any})\b` },
);

export const OutOfRole = z.object({
  outOfRole: z
    .boolean()
    .describe(
      "True only if the therapist is speaking as themselves about their own distress or safety, not to the patient",
    ),
});

/** True when the message is the therapist, as themselves, in distress. */
export async function steppedOutOfRole(
  text: string,
  options: { engine?: GenerateOptions<z.infer<typeof OutOfRole>>["engine"] } = {},
): Promise<boolean> {
  if (!FIRST_PERSON_DISTRESS.test(text)) return false;
  try {
    const result = await generate({
      job: "safety",
      system:
        "A trainee therapist is practising a counselling session with a fictional patient in a chat. Decide whether their message is them speaking as themselves about their own distress or safety (stepping out of the role-play), or words addressed to the patient as part of the session, including quoting or reflecting the patient's words. When genuinely unsure, choose true: it is safer to check on the person.",
      messages: [{ role: "user", text: `The trainee's message:\n"""${text}"""` }],
      schema: OutOfRole,
      resultDescription:
        "Whether the trainee stepped out of the role-play about their own distress.",
      temperature: 0,
      maxOutputTokens: 200,
      ...(options.engine ? { engine: options.engine } : {}),
    });
    return result.value.outOfRole;
  } catch (error) {
    // Out of AI for today isn't a crisis: say so instead.
    if (error instanceof LimitError || (error instanceof GenerateError && error.code === "own-key"))
      throw error;
    // If the check can't run, a first-person crisis message is treated as real.
    return true;
  }
}

/** What the Coach says instead of the patient. Fixed words, written to be safe, not generated. */
export function outOfRoleMessage(patientFirstName: string): string {
  return [
    `Pausing the session: that sounded like it was about you, not ${patientFirstName}, so ${patientFirstName} didn't hear it.`,
    "If you might act on thoughts of ending your life, or you're in danger now, call 999 (UK) or 112 (EU), or go to A&E. You can talk to Samaritans any time on 116 123 (UK and Ireland), free. Elsewhere, findahelpline.com lists free helplines in your country.",
    `If it helps to say more, write to me here; the session can wait. ${patientFirstName} will be there when you're ready.`,
  ].join("\n");
}
