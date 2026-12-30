import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { sayInstead } from "../server/patients/in-session.js";
import { SessionOut, StepOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Take back one of the therapist's replies and say other words at that moment instead: the session goes on from there, and everything after the old reply is gone for good. If those words were already evaluated with say-again, the evaluation stays with them. Returns what happened and the session as it is now.",
  schema: z.object({
    sessionId: z.string().min(1).describe("The session id; the patient's latest"),
    turnIdx: z
      .number()
      .int()
      .min(0)
      .describe("The reply to replace: therapistIdx from send-to-patient, or idx from get-session"),
    text: z.string().min(1).max(2000).describe("Exactly what the therapist says instead"),
  }),
  outputSchema: StepOut.extend({ session: SessionOut }),
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  run: async ({ sessionId, turnIdx, text }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => sayInstead(owner, sessionId, turnIdx, text));
  },
});
