import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { markMessage } from "../server/usage/messages.js";
import { patientErrors, requireAdmin, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description: "Mark a message from the contact form as read, or as unread again. Admin only.",
  schema: z.object({ id: z.string().min(1), read: z.boolean() }),
  outputSchema: z.object({ read: z.boolean() }),
  agentTool: false,
  errors: patientErrors,
  run: async ({ id, read }, ctx) => {
    requireAdmin(ctx);
    return withPatientErrors(async () => {
      await markMessage(id, read);
      return { read };
    });
  },
});
