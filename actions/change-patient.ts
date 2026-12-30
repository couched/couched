import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { changePatient } from "../server/patients/patients.js";
import { PatientFileOut } from "../server/patients/views.js";
import {
  patientErrors,
  requireUser,
  WHOLE_RESULT,
  withPatientErrors,
} from "./_lib/patient-errors.js";

export default defineAction({
  description:
    'Change a patient in plain words, e.g. "make her more closed off" or "give her a sister she\'s close to". In the middle of a session it takes effect from their next reply. Another gender brings another first name, unless the one they have suits. Returns the updated file and the intake fields that changed.',
  schema: z.object({
    id: z.string().min(1).describe("The patient id"),
    change: z.string().min(3).max(1000).describe("What to change, in the therapist's words"),
  }),
  outputSchema: PatientFileOut.extend({
    changed: z.array(z.string()),
    changeId: z.string().nullable(),
  }),
  ...WHOLE_RESULT,
  mcpTool: true,
  errors: patientErrors,
  searchHints: ["edit patient", "adjust patient", "make them more"],
  run: async ({ id, change }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => changePatient(owner, id, change));
  },
});
