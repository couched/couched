import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { suggest } from "../server/patients/suggestions.js";
import { SuggestionsOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "What the therapist could say to the patient's last message, before they reply: one line each from CBT, DBT, person-centred, psychodynamic and general, with why it fits. Only when the therapist asks for ideas or an example, never on its own. Nothing is said to the patient: to say one, send it with send-to-patient once the therapist has chosen it or put it in their own words.",
  schema: z.object({ sessionId: z.string().min(1).describe("The open session's id") }),
  outputSchema: SuggestionsOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["suggest", "what could I say", "what should I say", "I'm stuck"],
  run: async ({ sessionId }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => suggest(owner, sessionId));
  },
});
