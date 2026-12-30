import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { getPatientChanges } from "../server/patients/patients.js";
import { PatientChangesOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "What exactly was different in a patient's profile after each change, latest first: what went and what came. Only in the app: it can name what they are holding back.",
  schema: z.object({
    id: z.string().min(1).describe("The patient id from list-patients"),
    changeId: z.string().min(1).optional().describe("Only this change"),
  }),
  outputSchema: PatientChangesOut,
  http: { method: "GET" },
  mcpTool: false,
  errors: patientErrors,
  run: async ({ id, changeId }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => getPatientChanges(owner, id, changeId));
  },
});
