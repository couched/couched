import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { listTables } from "../server/usage/data.js";
import { patientErrors, requireAdmin, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description: "Every table in the database, with about how many rows it has. Admin only.",
  schema: z.object({}),
  outputSchema: z.object({
    tables: z.array(z.object({ name: z.string(), ours: z.boolean(), rows: z.number() })),
  }),
  http: { method: "GET" },
  // Everyone's words are in there: for a person looking, never for an assistant.
  agentTool: false,
  mcpTool: false,
  errors: patientErrors,
  run: async (_, ctx) => {
    requireAdmin(ctx);
    return withPatientErrors(async () => ({ tables: await listTables() }));
  },
});
