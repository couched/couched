import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { keepTalking } from "../server/patients/in-session.js";
import { SessionOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Carry on with a session when time is up (phase closing), because the therapist chooses to. From then on it has no time limit: it ends when they say goodbye or end it. The patient isn't told.",
  schema: z.object({ sessionId: z.string().min(1).describe("The open session's id") }),
  outputSchema: SessionOut,
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["ignore the time", "run over", "longer session"],
  run: async ({ sessionId }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => keepTalking(owner, sessionId));
  },
});
