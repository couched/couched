import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { deletePatient } from "../server/patients/patients.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description: "Delete a patient with all their sessions and memories. This can't be undone.",
  schema: z.object({ id: z.string().min(1).describe("The patient id") }),
  outputSchema: z.object({ id: z.string(), name: z.string(), message: z.string() }),
  http: { method: "DELETE" },
  mcpTool: true,
  needsApproval: true,
  errors: patientErrors,
  run: async ({ id }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => {
      const deleted = await deletePatient(owner, id);
      return { ...deleted, message: `Deleted ${deleted.name}.` };
    });
  },
});
