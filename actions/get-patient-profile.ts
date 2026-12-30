import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { getPatientProfile } from "../server/patients/patients.js";
import { PatientProfileOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Everything about a patient, what they are holding back included, for a therapist who has chosen to look. Only in the app: an assistant that knew it could give it away in the middle of a session.",
  schema: z.object({ id: z.string().min(1).describe("The patient id from list-patients") }),
  outputSchema: PatientProfileOut,
  http: { method: "GET" },
  mcpTool: false,
  errors: patientErrors,
  run: async ({ id }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => getPatientProfile(owner, id));
  },
});
