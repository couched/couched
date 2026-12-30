import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { listPatients } from "../server/patients/patients.js";
import { PatientSummaryOut } from "../server/patients/views.js";
import { requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "List the therapist's patients, most recently seen first, with a one-line summary, the number of sessions, and the id of any session still open.",
  schema: z.object({}),
  outputSchema: z.object({ patients: z.array(PatientSummaryOut) }),
  http: { method: "GET" },
  mcpTool: true,
  run: async (_args, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => ({ patients: await listPatients(owner) }));
  },
});
