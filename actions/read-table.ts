import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { PatientError } from "../server/patients/errors.js";
import { readTable } from "../server/usage/data.js";
import { patientErrors, requireAdmin, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "One page of a database table, newest first, to read and never to change. Passwords, sign-in tokens and keys are left out. Admin only.",
  schema: z.object({
    table: z.string().min(1).max(63),
    search: z.string().max(200).default(""),
    from: z.coerce.number().int().min(0).default(0),
  }),
  outputSchema: z.object({
    columns: z.array(z.object({ name: z.string(), type: z.string(), shown: z.boolean() })),
    rows: z.array(z.array(z.string().nullable())),
    total: z.number(),
  }),
  http: { method: "GET" },
  agentTool: false,
  mcpTool: false,
  errors: patientErrors,
  run: async ({ table, search, from }, ctx) => {
    requireAdmin(ctx);
    return withPatientErrors(async () => {
      const page = await readTable(table, { search, from });
      if (!page) throw new PatientError("not-found", "There is no such table.", 404);
      return page;
    });
  },
});
