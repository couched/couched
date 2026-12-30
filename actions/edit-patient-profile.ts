import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { ProfileEdits } from "../server/domain/profile-parts.js";
import { editPatient } from "../server/patients/patients.js";
import { PatientProfileOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Rewrite parts of a patient's full profile, word for word as the therapist wants them; the age, pronouns and job shown on their own follow. In a session it holds from the patient's next reply. Only in the app, like reading the profile; anyone else changes a patient in plain words with change-patient.",
  schema: z.object({
    id: z.string().min(1).describe("The patient id"),
    edits: ProfileEdits.describe("Only the parts that are different"),
  }),
  outputSchema: PatientProfileOut,
  agentTool: false,
  mcpTool: false,
  errors: patientErrors,
  run: async ({ id, edits }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => editPatient(owner, id, edits));
  },
});
