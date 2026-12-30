import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { getPatientFile } from "../server/patients/patients.js";
import { PatientFileOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Read a patient's file: their name, age and work, the short email they sent, anything they have said in a session that they held back at first, and their sessions. Never includes what they haven't said yet.",
  schema: z.object({ id: z.string().min(1).describe("The patient id from list-patients") }),
  outputSchema: PatientFileOut,
  http: { method: "GET" },
  mcpTool: true,
  errors: patientErrors,
  run: async ({ id }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => getPatientFile(owner, id));
  },
});
