import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { listPeople } from "../server/usage/admin.js";
import { patientErrors, requireAdmin, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Everyone with an account, for the admin page: joined, last seen, sessions, cost, own key or not. Never what they wrote.",
  schema: z.object({
    search: z.string().max(200).default(""),
    from: z.coerce.number().int().min(0).default(0),
  }),
  outputSchema: z.object({
    total: z.number(),
    people: z.array(
      z.object({
        email: z.string(),
        joined: z.string(),
        seen: z.string().nullable(),
        sessions: z.number(),
        spentToday: z.number(),
        spent: z.number(),
        ownKey: z.boolean(),
        limit: z.number().nullable(),
        paused: z.boolean(),
      }),
    ),
  }),
  http: { method: "GET" },
  mcpTool: false,
  errors: patientErrors,
  run: async ({ search, from }, ctx) => {
    requireAdmin(ctx);
    return withPatientErrors(() => listPeople(search, from));
  },
});
