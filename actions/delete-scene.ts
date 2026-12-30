import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { deleteScene } from "../server/patients/practice.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description: "Delete one practice scene, with every try at it and what was asked about it.",
  schema: z.object({ id: z.string().min(1).describe("The scene's id from list-scenes") }),
  outputSchema: z.object({ id: z.string() }),
  http: { method: "DELETE" },
  mcpTool: true,
  needsApproval: true,
  errors: patientErrors,
  run: async ({ id }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(async () => {
      await deleteScene(owner, id);
      return { id };
    });
  },
});
