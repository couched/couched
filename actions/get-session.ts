import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { getSession } from "../server/patients/sessions.js";
import { SessionOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Read a session's transcript: what the therapist and patient said, notes from the room, the clock, and any replies that were evaluated.",
  schema: z.object({ id: z.string().min(1).describe("The session id") }),
  outputSchema: SessionOut,
  http: { method: "GET" },
  mcpTool: true,
  errors: patientErrors,
  run: async ({ id }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => getSession(owner, id));
  },
});
