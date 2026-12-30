import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { reopenSession } from "../server/patients/in-session.js";
import { SessionOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Open a session again that has ended, to carry on where it was. Only the ending goes, with any feedback on the whole session; everything said before it stays, and the patient doesn't remember the goodbye. Only their latest session can be reopened: for an earlier one, the sessions after it have to be deleted first, latest first (see delete-session). Not when the patient walked out: take back the reply that made them leave instead.",
  schema: z.object({
    sessionId: z.string().min(1).describe("The ended session's id; the patient's latest"),
  }),
  outputSchema: z.object({
    text: z
      .string()
      .nullable()
      .describe("The therapist's own goodbye, if that is what ended it: it goes with the ending"),
    session: SessionOut,
  }),
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["undo ending", "continue ended session", "resume session"],
  run: async ({ sessionId }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => reopenSession(owner, sessionId));
  },
});
