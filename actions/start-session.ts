import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { startSession } from "../server/patients/sessions.js";
import { StartedOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Start a session with a patient: the therapist speaks first. If a session with them is already open, returns that one instead. Returns the session and the opening note. A patient who was treated badly, or sent away in the first minutes, may not come: then their last session comes back, ended, with `stopped` true, and there are no more with them unless a reply in it is taken back or it is reopened.",
  schema: z.object({ patientId: z.string().min(1).describe("The patient id") }),
  outputSchema: StartedOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["begin session", "see the patient", "talk to the patient"],
  run: async ({ patientId }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => startSession(owner, patientId));
  },
});
