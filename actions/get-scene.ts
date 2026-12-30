import { defineAction } from "@agent-native/core/action";
import { z } from "zod";

import { getScene } from "../server/patients/practice.js";
import { SceneFileOut } from "../server/patients/views.js";
import { patientErrors, requireUser, withPatientErrors } from "./_lib/patient-errors.js";

export default defineAction({
  description:
    "Open a practice scene again: what was said, every try at it and how each did, and what was asked about it.",
  schema: z.object({ id: z.string().min(1).describe("The scene id, from start-practice") }),
  outputSchema: SceneFileOut,
  http: { method: "GET" },
  mcpTool: true,
  errors: patientErrors,
  run: async ({ id }, ctx) => {
    const owner = requireUser(ctx);
    return withPatientErrors(() => getScene(owner, id));
  },
});
