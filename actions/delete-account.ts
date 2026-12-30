import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { eraseAccount } from "../server/account/erase.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description: "Delete the therapist's own account and everything in it. This can't be undone.",
  schema: z.object({ email: z.string().describe("Their own email, typed out, to be sure") }),
  outputSchema: z.object({ deleted: z.literal(true) }),
  // Only a person, in the app: never the Coach or an assistant.
  agentTool: false,
  mcpTool: false,
  needsApproval: true,
  errors: patientErrors,
  run: async ({ email }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => {
      if (email.trim().toLowerCase() !== owner.toLowerCase())
        patientErrors.fail("That isn’t the email of this account.", "not_found", {
          statusCode: 422,
        });
      await eraseAccount(owner);
      return { deleted: true as const };
    });
  },
});
