import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { listMessages } from "../server/usage/messages.js";
import { patientErrors, requireAdmin, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description: "Messages from the contact form, unread first. Admin only.",
  schema: z.object({ shown: z.coerce.number().int().min(0).default(0) }),
  outputSchema: z.object({
    total: z.number(),
    unread: z.number(),
    messages: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        email: z.string(),
        text: z.string(),
        account: z.string().nullable(),
        read: z.boolean(),
        at: z.string(),
      }),
    ),
  }),
  http: { method: "GET" },
  agentTool: false,
  errors: patientErrors,
  run: async ({ shown }, ctx) => {
    requireAdmin(ctx);
    return withPatientErrors(() => listMessages(shown));
  },
});
