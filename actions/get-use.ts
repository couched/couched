import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { myUse } from "../server/usage/mine.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";
import { UseOut } from "./_lib/use-out.js";

export default defineAction({
  description:
    "How much AI the therapist has used today, their daily limit, and whether they use their own Claude key. Amounts are millionths of a dollar.",
  schema: z.object({}),
  outputSchema: UseOut,
  http: { method: "GET" },
  mcpTool: true,
  errors: patientErrors,
  run: async (_args, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => myUse(owner));
  },
});
