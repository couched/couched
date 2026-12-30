import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { listScenes } from "../server/patients/practice.js";
import { SceneSummaryOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "The skills the therapist has practised, latest first: which skill, and with whom. Open one again with get-scene.",
  schema: z.object({}),
  outputSchema: z.object({ scenes: z.array(SceneSummaryOut) }),
  http: { method: "GET" },
  mcpTool: true,
  errors: patientErrors,
  run: async (_args, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => ({ scenes: await listScenes(owner) }));
  },
});
