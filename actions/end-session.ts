import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { endSession } from "../server/patients/in-session.js";
import { StepOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "End an open session, with a last word to the patient if the therapist wants one. The patient says something on the way out and leaves. Returns what happened, in order.",
  schema: z.object({
    sessionId: z.string().min(1).describe("The open session id"),
    words: z
      .string()
      .trim()
      .max(2000)
      .optional()
      .describe(
        "Exactly what the therapist says to the patient as they end it, if they said something. Never your own words",
      ),
  }),
  outputSchema: StepOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["finish session", "stop session", "wrap up"],
  run: async ({ sessionId, words }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => endSession(owner, sessionId, { words: words || null }), {
      finishing: true,
    });
  },
});
