import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { deleteMessage } from "../server/usage/messages.js";
import { patientErrors, requireAdmin, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description: "Delete a message from the contact form for good. Admin only.",
  schema: z.object({ id: z.string().min(1) }),
  outputSchema: z.object({ id: z.string() }),
  http: { method: "DELETE" },
  agentTool: false,
  needsApproval: true,
  errors: patientErrors,
  run: async ({ id }, ctx) => {
    requireAdmin(ctx);
    return withPatientErrors(async () => {
      await deleteMessage(id);
      return { id };
    });
  },
});
