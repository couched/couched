import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { deleteSession } from "../server/patients/in-session.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Delete a patient's latest session, as if it never happened: the patient forgets it and goes back to how they were. The patient stays. This can't be undone.",
  schema: z.object({ id: z.string().min(1).describe("The session id; the patient's latest") }),
  outputSchema: z.object({ id: z.string(), patientName: z.string() }),
  http: { method: "DELETE" },
  mcpTool: true,
  needsApproval: true,
  errors: patientErrors,
  run: async ({ id }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => deleteSession(owner, id));
  },
});
