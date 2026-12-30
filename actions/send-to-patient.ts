import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { sendToPatient } from "../server/patients/in-session.js";
import { StepOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Say something to the patient in an open session, as the therapist. Returns what happened, in order (the patient's reply and any note from the room such as \"About fifteen minutes left.\"), and the session's phase. A session holds about thirteen replies. When time is up (phase closing), say goodbye, or use keep-talking to go on without a limit. While risk is being talked about a session can run over; your goodbye ends it.",
  schema: z.object({
    sessionId: z.string().min(1).describe("The open session id from start-session"),
    text: z.string().min(1).max(2000).describe("Exactly what the therapist says"),
  }),
  outputSchema: StepOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  run: async ({ sessionId, text }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => sendToPatient(owner, sessionId, text));
  },
});
