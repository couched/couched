import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { accountEmail } from "../server/usage/admin.js";
import { isAdmin, setPersonLimit } from "../server/usage/limits.js";
import { patientErrors, requireAdmin, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Give one person their own daily limit, or pause their account so they can't use any AI. Admin only.",
  schema: z.object({
    email: z.string().min(3).max(320),
    limit: z
      .number()
      .int()
      .min(0)
      .max(1_000_000_000_000)
      .nullable()
      .describe("Millionths of a dollar a day; null for the same as everyone"),
    paused: z.boolean(),
  }),
  outputSchema: z.object({ limit: z.number().nullable(), paused: z.boolean() }),
  mcpTool: false,
  errors: patientErrors,
  run: async ({ email, limit, paused }, ctx) => {
    requireAdmin(ctx);
    return withPatientErrors(async () => {
      // As the account has it: limits are looked up by that exact email.
      const account = await accountEmail(email);
      if (!account)
        return patientErrors.fail("No account with that email.", "not_found", {
          statusCode: 404,
        });
      if (paused && isAdmin(account))
        patientErrors.fail("An admin can't be paused.", "not_found", { statusCode: 400 });
      await setPersonLimit(account, limit, paused);
      return { limit, paused };
    });
  },
});
