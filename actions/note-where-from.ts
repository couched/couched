import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { setCameFrom } from "../server/usage/limits.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Note, once, which site's link someone followed to get here. The page calls it after they sign up.",
  schema: z.object({
    from: z
      .string()
      .regex(/^[a-z0-9][a-z0-9._-]{0,79}$/)
      .describe('A host name or a utm_source, like "news.ycombinator.com"'),
  }),
  outputSchema: z.object({ noted: z.boolean() }),
  mcpTool: false,
  errors: patientErrors,
  run: async ({ from }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => {
      await setCameFrom(owner, from);
      return { noted: true };
    });
  },
});
