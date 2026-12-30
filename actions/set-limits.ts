import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { currentLimits, setLimits } from "../server/usage/limits.js";
import { patientErrors, requireAdmin, withPatientErrors } from "./_lib/patient-errors.js";

const micros = z
  .number()
  .int()
  .min(0)
  .max(1_000_000_000_000)
  .nullable()
  .describe("Millionths of a dollar a day; null for no limit");

export default defineAction({
  description: "Set how much AI each person, and the whole site, may use in a day. Admin only.",
  schema: z.object({ person: micros, site: micros }),
  outputSchema: z.object({ person: z.number().nullable(), site: z.number().nullable() }),
  mcpTool: false,
  errors: patientErrors,
  run: async (limits, ctx) => {
    requireAdmin(ctx);
    return withPatientErrors(async () => {
      await setLimits(limits);
      return currentLimits();
    });
  },
});
