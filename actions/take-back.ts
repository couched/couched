import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { takeBack } from "../server/patients/in-session.js";
import { SessionOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Take back one of the therapist's replies and everything after it. The patient goes back to how they felt before it and doesn't remember it; a change made to who they are stays. If the session had ended, it opens again. Returns the words taken back and the session as it is now. Can't be undone.",
  schema: z.object({
    sessionId: z.string().min(1).describe("The session id; the patient's latest"),
    turnIdx: z
      .number()
      .int()
      .min(0)
      .describe(
        "The reply to take back: therapistIdx from send-to-patient, or idx from get-session",
      ),
  }),
  outputSchema: z.object({ text: z.string(), session: SessionOut }),
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["undo", "revert", "try again", "rewind"],
  run: async ({ sessionId, turnIdx }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => takeBack(owner, sessionId, turnIdx));
  },
});
